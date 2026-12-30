//! The shared check of a limits table: which values a row accepts, what a
//! refusal carries (the row's most, or the most of a setter that refuses by
//! itself), that a refusal or an unknown key changes nothing, and which keys
//! a table has.

use super::*;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Pair {
    small: u64,
    large: u64,
}

const START: Pair = Pair {
    small: 3,
    large: 50,
};

/// The most the owner of `guarded` accepts by itself, below the row's.
const OWNERS_MOST: u64 = 4;

const SPECS: &[LimitSpec<Pair>] = &[
    LimitSpec::new(
        "maxSmall",
        10,
        "The small one.",
        |pair| pair.small,
        |pair, value| {
            pair.small = value;
            Ok(())
        },
    ),
    LimitSpec::new(
        "maxLarge",
        u64::MAX,
        "The large one.",
        |pair| pair.large,
        |pair, value| {
            pair.large = value;
            Ok(())
        },
    ),
];

/// A table whose one row writes through a setter that refuses by itself.
const GUARDED: &[LimitSpec<Pair>] = &[LimitSpec::new(
    "maxGuarded",
    10,
    "The one its owner guards.",
    |pair| pair.small,
    |pair, value| {
        if value > OWNERS_MOST {
            return Err(OWNERS_MOST);
        }
        pair.small = value;
        Ok(())
    },
)];

impl Table for Pair {
    fn set(&mut self, key: &str, value: u64) -> Set {
        set(SPECS, self, key, value)
    }

    fn has(key: &str) -> bool {
        has(SPECS, key)
    }
}

#[test]
fn a_value_from_one_to_the_most_is_set_on_its_own_field() {
    for value in [1, 2, 9, 10] {
        let mut pair = START;
        assert_eq!(set(SPECS, &mut pair, "maxSmall", value), Set::Done);
        assert_eq!(
            pair,
            Pair {
                small: value,
                large: 50
            }
        );
    }
    let mut pair = START;
    assert_eq!(set(SPECS, &mut pair, "maxLarge", u64::MAX), Set::Done);
    assert_eq!(
        pair,
        Pair {
            small: 3,
            large: u64::MAX
        }
    );
}

#[test]
fn zero_and_one_past_the_most_are_out_of_range_and_change_nothing() {
    for given in [0, 11, u64::MAX] {
        let mut pair = START;
        assert_eq!(
            set(SPECS, &mut pair, "maxSmall", given),
            Set::OutOfRange(OutOfRange {
                key: "maxSmall",
                given,
                most: 10
            })
        );
        assert_eq!(pair, START);
    }
    let mut pair = START;
    assert_eq!(
        set(SPECS, &mut pair, "maxLarge", 0),
        Set::OutOfRange(OutOfRange {
            key: "maxLarge",
            given: 0,
            most: u64::MAX
        })
    );
    assert_eq!(pair, START);
}

#[test]
fn a_key_of_no_row_is_not_mine_and_changes_nothing() {
    for key in ["", "maxsmall", "maxSmall ", "small", "maxPages"] {
        let mut pair = START;
        assert_eq!(set(SPECS, &mut pair, key, 5), Set::NotMine);
        assert_eq!(pair, START);
    }
    let mut unit = ();
    assert_eq!(set::<()>(&[], &mut unit, "maxSmall", 5), Set::NotMine);
}

#[test]
fn a_row_reads_the_value_in_effect() {
    let mut pair = START;
    let read = |pair: &Pair| {
        SPECS
            .iter()
            .map(|spec| spec.value(pair))
            .collect::<Vec<_>>()
    };
    assert_eq!(read(&pair), [3, 50]);
    assert_eq!(set(SPECS, &mut pair, "maxLarge", 7), Set::Done);
    assert_eq!(read(&pair), [3, 7]);
    assert_eq!(SPECS[0].doc, "The small one.");
}

#[test]
fn a_value_the_rows_own_setter_refuses_is_out_of_range_with_the_setters_most() {
    for value in [1, 4] {
        let mut pair = START;
        assert_eq!(set(GUARDED, &mut pair, "maxGuarded", value), Set::Done);
        assert_eq!(
            pair,
            Pair {
                small: value,
                large: 50
            }
        );
    }
    // 5 to 10 pass the row's check and are refused by the setter, with the
    // setter's most; 11 is refused by the row, with the row's.
    for (given, most) in [(5, 4), (10, 4), (11, 10), (0, 10)] {
        let mut pair = START;
        assert_eq!(
            set(GUARDED, &mut pair, "maxGuarded", given),
            Set::OutOfRange(OutOfRange {
                key: "maxGuarded",
                given,
                most
            })
        );
        assert_eq!(pair, START);
    }
}

#[test]
fn a_table_has_the_keys_of_its_rows_and_no_other() {
    assert!(has(SPECS, "maxSmall"));
    assert!(has(SPECS, "maxLarge"));
    for key in ["", "maxsmall", "maxSmall ", "maxGuarded"] {
        assert!(!has(SPECS, key), "{key:?}");
    }
    assert!(!has::<()>(&[], "maxSmall"));
}

#[test]
fn a_table_answers_through_the_trait_as_its_rows_do() {
    fn offer<T: Table>(table: &mut T, key: &str, value: u64) -> (bool, Set) {
        (T::has(key), table.set(key, value))
    }
    let mut pair = START;
    assert_eq!(offer(&mut pair, "maxSmall", 9), (true, Set::Done));
    assert_eq!(pair.small, 9);
    assert_eq!(
        offer(&mut pair, "maxSmall", 11),
        (
            true,
            Set::OutOfRange(OutOfRange {
                key: "maxSmall",
                given: 11,
                most: 10
            })
        )
    );
    assert_eq!(offer(&mut pair, "maxPages", 1), (false, Set::NotMine));
    assert_eq!(
        pair,
        Pair {
            small: 9,
            large: 50
        }
    );
}

#[test]
fn a_row_built_while_the_program_runs_is_the_same_row() {
    // The tables above are built by the compiler; this one is not.
    let key = String::from("maxSmall").leak();
    let row = LimitSpec::new(
        key,
        10,
        "The small one.",
        |pair: &Pair| pair.small,
        |pair, value| {
            pair.small = value;
            Ok(())
        },
    );
    assert_eq!(
        (row.key, row.most, row.doc),
        ("maxSmall", 10, "The small one.")
    );
    let mut pair = START;
    assert_eq!(row.value(&pair), 3);
    let rows = [row];
    assert_eq!(set(&rows, &mut pair, "maxSmall", 10), Set::Done);
    assert_eq!(rows[0].value(&pair), 10);
    assert_eq!(
        set(&rows, &mut pair, "maxSmall", 11),
        Set::OutOfRange(OutOfRange {
            key: "maxSmall",
            given: 11,
            most: 10
        })
    );
}

#[test]
fn the_next_table_is_asked_only_when_the_key_is_no_row_of_this_one() {
    let refused = Set::OutOfRange(OutOfRange {
        key: "maxSmall",
        given: 0,
        most: 10,
    });
    assert_eq!(Set::NotMine.or_else(|| Set::Done), Set::Done);
    assert_eq!(Set::NotMine.or_else(|| refused), refused);
    assert_eq!(Set::NotMine.or_else(|| Set::NotMine), Set::NotMine);
    for answer in [Set::Done, refused] {
        assert_eq!(answer.or_else(|| panic!("asked")), answer);
    }
}

#[test]
fn a_value_below_the_most_names_the_key_that_raises_it() {
    for (key, value, setting) in [
        ("maxSmall", 1, Some("maxSmall")),
        ("maxSmall", 9, Some("maxSmall")),
        ("maxSmall", 10, None),
        ("maxSmall", 11, None),
        ("maxLarge", 11, Some("maxLarge")),
        ("maxOther", 1, None),
    ] {
        assert_eq!(super::setting(SPECS, key, value), setting, "{key}={value}");
    }
}
