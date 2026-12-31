//! The server's flags that set a limit: one for each row of the two tables
//! (`shojiku_authoring::limits::flags`), so a new limit is a flag without a
//! change here. The values are checked while the flags are parsed, so a server
//! with a wrong one does not start.

use super::{HostLimits, ServerLimits};
use clap::error::ErrorKind;
use clap::{ArgMatches, Args, Command, FromArgMatches};
use shojiku_authoring::limits::flags::{flags, given};
use shojiku_authoring::limits::{from_pairs, refusals, rows};
use shojiku_authoring::{LimitRow, Limits};

/// Every limit the server takes, the engine's first.
fn all() -> impl Iterator<Item = LimitRow> {
    Limits::specs().chain(rows(ServerLimits::SPECS, ServerLimits::default()))
}

impl Args for HostLimits {
    fn augment_args(command: Command) -> Command {
        command.args(flags(all()))
    }

    fn augment_args_for_update(command: Command) -> Command {
        Self::augment_args(command)
    }
}

impl FromArgMatches for HostLimits {
    fn from_arg_matches(matches: &ArgMatches) -> Result<Self, clap::Error> {
        from_pairs(given(matches, all()).into_iter().map(|(_, pair)| pair))
            .map_err(|errors| clap::Error::raw(ErrorKind::ValueValidation, refusals(&errors)))
    }

    /// The limits on the new command line replace the ones from before as a
    /// whole. A command line with none keeps them, as clap keeps the value of
    /// a flag that is not given.
    fn update_from_arg_matches(&mut self, matches: &ArgMatches) -> Result<(), clap::Error> {
        if !given(matches, all()).is_empty() {
            *self = Self::from_arg_matches(matches)?;
        }
        Ok(())
    }
}
