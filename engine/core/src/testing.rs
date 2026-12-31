//! What this crate's unit tests share.

/// Runs `read` on a thread of [`crate::yaml::DEEP_DOCUMENT_STACK`].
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
