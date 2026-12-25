//! What this crate's unit tests share.

/// Runs `read` on a thread of [`crate::yaml::DEEP_DOCUMENT_STACK`]. An
/// overflow aborts the whole test binary, so a regression is loud rather than
/// a failed assertion.
pub(crate) fn on_a_deep_document_stack<T: Send + 'static>(
    read: impl FnOnce() -> T + Send + 'static,
) -> T {
    std::thread::Builder::new()
        .stack_size(crate::yaml::DEEP_DOCUMENT_STACK)
        .spawn(read)
        .expect("spawn")
        .join()
        .expect("no panic")
}
