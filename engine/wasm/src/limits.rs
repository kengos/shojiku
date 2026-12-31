//! The limits a JS host sets on its session (`setLimits`): the check of the
//! whole set, and what a JS number is as a value of one.
//!
//! In the core and not in the shim, which no host test compiles.

use crate::error::WasmError;
use crate::session::Session;
use serde_json::Value;
use shojiku_authoring::Limits;

/// The first whole number that a limit cannot be read from: 2 to the 64th.
const PAST_U64: f64 = 18_446_744_073_709_551_616.0;

impl Session {
    /// Replaces the limits of the session: the ones named are set, and every
    /// other one is back at its default, so an empty set resets them all. They
    /// hold for the calls that follow. A set with a mistake in it changes
    /// nothing.
    ///
    /// # Errors
    /// Every pair that is refused, in the order given.
    pub fn set_limits(&mut self, pairs: &[(String, Value)]) -> Result<(), WasmError> {
        self.limits = Limits::from_json_pairs(pairs).map_err(WasmError::InvalidLimit)?;
        Ok(())
    }
}

/// A JS value as the value of a limit: `number` is what it holds when it is a
/// JS number, and `None` when it is anything else. A whole number from 0 is
/// that integer; the rest is `null`, which the check refuses as no whole
/// number. JS has one kind of number, so `1000.0` is `1000` here.
pub fn limit_value(number: Option<f64>) -> Value {
    match number {
        Some(number) if number.fract() == 0.0 && (0.0..PAST_U64).contains(&number) => {
            Value::from(number as u64)
        }
        _ => Value::Null,
    }
}
