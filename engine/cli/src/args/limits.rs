//! The flags that set a limit of the engine: one for each limit
//! (`shojiku_authoring::limits::flags`), and `--limit KEY=VALUE`, which names
//! the key itself. A new limit is a flag without a change here.
//!
//! A value that clap cannot read as a number, in a flag of its own, is clap's
//! to refuse. Everything else (the key, the range, a key given twice) is the
//! check every host shares, so it fails like the rest of the command does, with
//! the `--report` an SDK reads.

use crate::CliError;
use clap::{Arg, ArgAction, ArgMatches, Args, Command, FromArgMatches};
use serde_json::Value;
use shojiku_authoring::Limits;
use shojiku_authoring::limits::flags::{HEADING, flags, given};

/// The id of `--limit`. No limit's key is it: each starts with `max`.
const BY_KEY: &str = "limit";

/// The limits named on the command line, in the order written. They are not
/// checked yet.
#[derive(Debug, Clone, Default)]
pub struct LimitArgs {
    pairs: Vec<(String, Value)>,
}

impl LimitArgs {
    /// The limits the command runs under. A command asks before it reads a
    /// file.
    pub(crate) fn checked(&self) -> Result<Limits, CliError> {
        Limits::from_json_pairs(&self.pairs).map_err(CliError::InvalidLimit)
    }
}

impl Args for LimitArgs {
    fn augment_args(command: Command) -> Command {
        let by_key = Arg::new(BY_KEY)
            .long(BY_KEY)
            .value_name("KEY=VALUE")
            .value_parser(pair)
            // Appended, so that a limit given twice reaches the check.
            .action(ArgAction::Append)
            .help(
                "Set the limit KEY to VALUE (repeatable): `--limit maxPages=1000` is \
                 `--max-pages=1000`. The keys are in `shojiku capabilities`, under `limits`. \
                 Every command that reads a document takes every limit, and one the command does \
                 not use changes nothing",
            )
            .help_heading(HEADING);
        command.args(flags(Limits::specs())).arg(by_key)
    }

    fn augment_args_for_update(command: Command) -> Command {
        Self::augment_args(command)
    }
}

impl FromArgMatches for LimitArgs {
    fn from_arg_matches(matches: &ArgMatches) -> Result<Self, clap::Error> {
        let places = matches.indices_of(BY_KEY).unwrap_or_default();
        let by_key = matches.get_many::<(String, Value)>(BY_KEY);
        let by_key = places.zip(by_key.unwrap_or_default().cloned());
        let mut pairs: Vec<(usize, (String, Value))> = given(matches, Limits::specs())
            .into_iter()
            .map(|(place, (key, value))| (place, (key.to_string(), Value::from(value))))
            .chain(by_key)
            .collect();
        pairs.sort_by_key(|(place, _)| *place);
        Ok(Self {
            pairs: pairs.into_iter().map(|(_, pair)| pair).collect(),
        })
    }

    /// The limits on the new command line replace the ones from before as a
    /// whole. A command line with none keeps them, as clap keeps the value of
    /// a flag that is not given.
    fn update_from_arg_matches(&mut self, matches: &ArgMatches) -> Result<(), clap::Error> {
        let given = Self::from_arg_matches(matches)?;
        if !given.pairs.is_empty() {
            *self = given;
        }
        Ok(())
    }
}

/// One `--limit`, split at the first `=`. A value that is not a whole number
/// is kept as the text it is, for the check to refuse.
fn pair(text: &str) -> Result<(String, Value), String> {
    let (key, value) = text
        .split_once('=')
        .ok_or("it is KEY=VALUE, such as maxPages=1000")?;
    let value = value
        .parse::<u64>()
        .map_or_else(|_| Value::from(value), Value::from);
    Ok((key.to_string(), value))
}

#[cfg(test)]
mod tests;
