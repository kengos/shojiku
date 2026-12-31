//! What an entry point asks [`deliver`](super::deliver) to run.
//!
//! A VALUE rather than a closure per entry point, and the reason is
//! measurable: a closure is a separate function in every copy of this crate,
//! so one written at six call sites is six functions, each dead in whichever
//! copy does not call it — which the coverage gate reads as unreached code
//! while every merged view shows green. One enum means one closure, at one
//! site, that every entry point drives.
//!
//! This module is also where the pointer-taking operations borrow their
//! arguments. Everything below hands plain slices to `ops`, so no code that
//! can get a document wrong ever sees a pointer.

use crate::input::{
    self, MAX_ALGORITHM_BYTES, MAX_ANCHOR_BYTES, MAX_KEY_BYTES, MAX_OPTIONS_BYTES,
    MAX_PASSPHRASE_BYTES, MAX_PDF_BYTES,
};
use crate::ops;
use crate::options;
use crate::request::Request;
use crate::result::ShojikuResult;
use crate::status::Failure;
use shojiku_authoring::Limits;

/// The stack every operation runs on, whatever the calling thread has.
///
/// The host decides its threads' stacks — 1 MiB for a JVM or Ruby thread,
/// 512 KiB for a plain macOS pthread — and a document at the YAML door's
/// depth bound needs about 450 KiB in a release build and about 3 MiB in a
/// debug one. 8 MiB, the usual Linux main-thread stack, covers both with room;
/// it is address space, and only the pages a call touches are committed.
const ENGINE_STACK: usize = 8 << 20;

/// A `(pointer, length)` argument as it arrives from C.
pub(super) type Arg = (*const u8, usize);

/// An operation over a document: the request, and the limits it is read under.
pub(super) type Run = fn(&Request, &Limits) -> Result<ShojikuResult, Failure>;

/// One unit of work, with its inputs still in raw form.
pub(super) enum Work {
    /// Engine info: no inputs at all.
    Info,
    /// One of the envelope-taking operations.
    Document {
        options: Arg,
        request: Arg,
        run: Run,
    },
    /// Signing, whose inputs are bytes rather than an envelope.
    Sign {
        pdf: Arg,
        key: Arg,
        cert: Arg,
        pass: Arg,
    },
    /// The first half of signing with a key held elsewhere.
    SignPrepare { pdf: Arg, cert: Arg, algorithm: Arg },
    /// The second half: a signature made elsewhere, coming back.
    SignComplete {
        pdf: Arg,
        cert: Arg,
        algorithm: Arg,
        signature: Arg,
    },
    /// Verification: a signed document and the anchors to judge it against.
    Verify { pdf: Arg, anchors: Arg },
}

/// A [`Work`] lent to the one thread [`Work::on_engine_stack`] starts.
///
/// The raw pointers keep `Work` itself from crossing threads, and they
/// should: only this wrapper, made and consumed inside that function, may.
struct Lent<'a>(&'a Work);

// SAFETY: a `Lent` exists only inside `Work::on_engine_stack`, which hands it
// to a scoped thread and waits for that thread before returning, so every
// pointer is read inside the call it was lent for — the header's contract.
// The bytes behind them are read, never written.
unsafe impl Send for Lent<'_> {}

impl Lent<'_> {
    /// Runs the lent work. A method rather than a field access, so a closure
    /// captures the whole wrapper and not the `&Work` inside it.
    ///
    /// # Safety
    ///
    /// As [`Work::run`].
    unsafe fn run(self) -> Result<ShojikuResult, Failure> {
        // SAFETY: the caller's contract, as `Work::run` states it.
        unsafe { self.0.run() }
    }
}

impl Work {
    /// Runs [`Work::run`] on a thread of [`ENGINE_STACK`], waiting for it.
    ///
    /// A panic on that thread is raised again on the caller's, with its own
    /// payload, so the shield around this call reports it as before. A thread
    /// that cannot be started panics here, which the shield reports the same
    /// way.
    ///
    /// # Safety
    ///
    /// As [`Work::run`].
    pub(super) unsafe fn on_engine_stack(&self) -> Result<ShojikuResult, Failure> {
        let lent = Lent(self);
        std::thread::scope(|scope| {
            let engine = std::thread::Builder::new().name("shojiku".into());
            // SAFETY: the caller's contract, carried to a thread this scope joins.
            let run = move || unsafe { lent.run() };
            let thread = engine.stack_size(ENGINE_STACK).spawn_scoped(scope, run);
            let thread = thread.expect("the engine thread could not be started");
            thread
                .join()
                .unwrap_or_else(|panic| std::panic::resume_unwind(panic))
        })
    }

    /// The envelope-taking shape, named so the entry points that use it read
    /// as one line each. `options` is a null pointer for the three that take none.
    pub(super) fn document(options: Arg, request: Arg, run: Run) -> Work {
        Work::Document {
            options,
            request,
            run,
        }
    }

    /// Runs it.
    ///
    /// # Safety
    ///
    /// Every pointer this carries must satisfy the contract in
    /// `include/shojiku.h`.
    pub(super) unsafe fn run(&self) -> Result<ShojikuResult, Failure> {
        match *self {
            Work::Info => ops::info::run(),
            Work::Document {
                options,
                request,
                run,
            } => {
                // SAFETY: the caller's contract, as `Work::run` states it.
                unsafe { documented(options, request, run) }
            }
            Work::Sign {
                pdf,
                key,
                cert,
                pass,
            } => {
                // SAFETY: the caller's contract, as above.
                unsafe { signed(pdf, key, cert, pass) }
            }
            Work::SignPrepare {
                pdf,
                cert,
                algorithm,
            } => {
                // SAFETY: the caller's contract, as above.
                unsafe { sign_prepared(pdf, cert, algorithm) }
            }
            Work::SignComplete {
                pdf,
                cert,
                algorithm,
                signature,
            } => {
                // SAFETY: the caller's contract, as above.
                unsafe { sign_completed(pdf, cert, algorithm, signature) }
            }
            Work::Verify { pdf, anchors } => {
                // SAFETY: the caller's contract, as above.
                unsafe { verified(pdf, anchors) }
            }
        }
    }
}

/// Reads the options of an envelope-taking operation, then borrows its request
/// under the limits they set and runs it. In that order, so that the length of
/// the request is held to the caller's own limit before a byte of it is read.
///
/// # Safety
///
/// As [`shojiku_validate_with`](super::shojiku_validate_with).
unsafe fn documented(options: Arg, request: Arg, run: Run) -> Result<ShojikuResult, Failure> {
    // SAFETY: the pair describes a byte range the caller guarantees valid for
    // this call, or is null; the borrow does not outlive it.
    let options = unsafe { input::opt_bytes(options.0, options.1, MAX_OPTIONS_BYTES, "options")? };
    let limits = options::read(options)?;
    let cap = limits.request.cap();
    // SAFETY: as above, and null is refused.
    let raw = unsafe { input::bytes(request.0, request.1, cap, "request")? };
    let request = Request::parse(input::text(raw, "request")?)?;
    run(&request, &limits.engine)
}

/// Borrows the four byte arguments of `sign` and runs the operation.
///
/// Takes `(pointer, length)` pairs so every borrow fits one physical line: a
/// wrapped call whose `)?` lands on a line by itself leaves that line with no
/// region any run executes, and the coverage gate reads it as dead code.
///
/// # Safety
///
/// As [`shojiku_sign`](super::shojiku_sign).
unsafe fn signed(pdf: Arg, key: Arg, cert: Arg, pass: Arg) -> Result<ShojikuResult, Failure> {
    // SAFETY: each pair describes a byte range the caller guarantees valid for
    // this call; no borrow outlives it, and the key material is passed
    // through to the signer without being copied.
    unsafe {
        let pdf = input::bytes(pdf.0, pdf.1, MAX_PDF_BYTES, "pdf")?;
        let key = input::bytes(key.0, key.1, MAX_KEY_BYTES, "key")?;
        let cert = input::bytes(cert.0, cert.1, MAX_KEY_BYTES, "certificate")?;
        let pass = input::opt_bytes(pass.0, pass.1, MAX_PASSPHRASE_BYTES, "passphrase")?;
        ops::sign::run(pdf, key, cert, pass)
    }
}

/// Borrows the three byte arguments of `sign_prepare` and runs it.
///
/// # Safety
///
/// As [`shojiku_sign_prepare`](super::shojiku_sign_prepare).
unsafe fn sign_prepared(pdf: Arg, cert: Arg, algorithm: Arg) -> Result<ShojikuResult, Failure> {
    // SAFETY: each pair describes a byte range the caller guarantees valid
    // for this call, and no borrow outlives it.
    unsafe {
        let pdf = input::bytes(pdf.0, pdf.1, MAX_PDF_BYTES, "pdf")?;
        let cert = input::bytes(cert.0, cert.1, MAX_KEY_BYTES, "certificate")?;
        let raw = input::bytes(algorithm.0, algorithm.1, MAX_ALGORITHM_BYTES, "algorithm")?;
        ops::sign::external::prepare(pdf, cert, input::text(raw, "algorithm")?)
    }
}

/// Borrows the four byte arguments of `sign_complete` and runs it.
///
/// # Safety
///
/// As [`shojiku_sign_complete`](super::shojiku_sign_complete).
unsafe fn sign_completed(
    pdf: Arg,
    cert: Arg,
    algorithm: Arg,
    signature: Arg,
) -> Result<ShojikuResult, Failure> {
    // SAFETY: each pair describes a byte range the caller guarantees valid
    // for this call, and no borrow outlives it.
    unsafe {
        let pdf = input::bytes(pdf.0, pdf.1, MAX_PDF_BYTES, "pdf")?;
        let cert = input::bytes(cert.0, cert.1, MAX_KEY_BYTES, "certificate")?;
        let raw = input::bytes(algorithm.0, algorithm.1, MAX_ALGORITHM_BYTES, "algorithm")?;
        let max = ops::sign::external::MAX_SIGNATURE_BYTES;
        let signature = input::bytes(signature.0, signature.1, max, "signature")?;
        let algorithm = input::text(raw, "algorithm")?;
        ops::sign::external::complete(pdf, cert, algorithm, signature)
    }
}

/// Borrows the two byte arguments of `verify` and runs the operation.
///
/// # Safety
///
/// As [`shojiku_verify`](super::shojiku_verify).
unsafe fn verified(pdf: Arg, anchors: Arg) -> Result<ShojikuResult, Failure> {
    // SAFETY: each pair describes a byte range the caller guarantees valid
    // for this call, and no borrow outlives it.
    unsafe {
        let pdf = input::bytes(pdf.0, pdf.1, MAX_PDF_BYTES, "pdf")?;
        let anchors = input::bytes(anchors.0, anchors.1, MAX_ANCHOR_BYTES, "anchors")?;
        ops::verify::run(pdf, anchors)
    }
}
