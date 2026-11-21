# Ranking method

Method version: 1.7

## Reproducibility

The same data and the same method version give the same ranks, whatever the calculation date. Any method change needs a new version number and a dated entry in [decisions.md](decisions.md).

## What is measured

Each exercise has one measure, compared against Strength Level thresholds.

| Measure | Exercises               | Performance                              |
| ------- | ----------------------- | ---------------------------------------- |
| `1rm`   | loaded exercises        | estimated one-repetition maximum (kg)    |
| `reps`  | bodyweight exercises    | estimated maximum repetitions in one set |
| `time`  | holds such as the plank | seconds held                             |
| none    | cardio                  | tracked, unranked                        |

### Estimated one-repetition maximum

Epley formula: `1RM = load × (1 + (reps + RIR) / 30)`.

- **RIR**: repetitions in reserve, equal to `10 − RPE`. An RPE of 6 means "4 or more in reserve" and counts as 4, a lower bound. A RIR above 4, which the Liftrank CSV format accepts, counts as 4 for the same reason. A missing RIR counts as 0, also a lower bound.
- **Ignored sets**: warm-up sets and failed loads.
- **Formula choice**: Liftrank uses Epley everywhere because the usual sets are around 10 repetitions.
- **Accuracy**: the estimate overshoots more and more above about 10 repetitions (Mayhew et al., 1995), and RIR estimates are off by about one repetition on average (Halperin et al., 2022). The value serves comparison and does not claim to be a true maximum.

### Maximum repetitions

1. Estimated maximum of a set: `reps + RIR`, with a missing RIR counted as 0 and a RIR above 4 counted as 4. A set taken to failure (RPE 10) counts as performed. This method is a project choice and has no published source.
2. Added load, such as a kettlebell during a Russian twist, is converted into equivalent repetitions at body weight. The Epley formula is applied to body weight plus added load, `total = (body weight + added load) × (1 + (reps + RIR) / 30)`, then read back as repetitions at body weight, `30 × (total / body weight − 1)`. The whole body weight counts as lifted, which fits a pull-up better than a Russian twist; no published study validates this conversion for bodyweight exercises. The body weight is the one of the set's day (see [Body weight](#body-weight)).
3. Equivalent repetitions are compared to the thresholds in repetitions. Without added load, they equal the estimated maximum.

### Time

Seconds held until the position breaks. A fixed duration counts as a lower bound.

## Comparable load

Dated load rules describe how a load was entered, following the Strength Level FAQ.

- **Free barbells**: total weight, bar included. If a period was logged as plates only, the empty bar weight is added. An unknown empty weight leaves the exercise unranked.
- **Smith machine and leg press**: plates only.
- **Dumbbells**: one dumbbell.
- **Cables**: the stack on one side.
- **Non-comparable periods**: sets are ignored for ranking, and the rule's comment becomes the reason.
- **Assisted exercises**: a machine or band that takes off part of the body weight gives no comparable load. Hevy exports the assistance as a positive load, the same as added load, so an assisted exercise needs an open-ended non-comparable rule to stay unranked. Without one, the assistance counts as added load.

## Body weight

Body weights are dated, and a date uses the latest weight dated that day or before. Before the first dated weight, no body weight is known.

- **Thresholds** use the weight of the date being ranked, so the comparison is made with people of the current weight.
- **The added-load conversion** uses the weight of the set's day, so a set keeps what was lifted that day.
- **Before the first weight**: no exercise is ranked on such a date, and a `reps` set done before it stays unranked even later, because its conversion needs the weight of its day. Loads and holds done before it count once a weight is known, because their score does not use body weight.
- **Current ranks** use the latest weight, so a weight entered since the last session counts at once. The history keeps the weight of each date, so its last point may differ from the current ranks until the next session.

## Ranking

1. **Exercise score**: best performance over the 28 days ending at the last recorded session, regardless of the calculation date.
2. **Thresholds**: the Strength Level thresholds for the body weight of the reference date (see [Body weight](#body-weight)), interpolated linearly between two body-weight rows.
3. **Estimated percentile**: linear interpolation between the percentiles of the levels (Beginner, Novice, Intermediate, Advanced, Elite), which the reference data provides. Above Elite, the percentile keeps rising at the same slope as between Advanced and Elite, capped at 99.99 %.
4. **Below Beginner**: Liftrank keeps a straight line, so every kilogram is worth the same and progress stays regular.
5. **Age**: ignored, because its effect stayed small in calculator tests.
6. **Rank**: derived from the rank scale described below, with points from 0 to 99 inside the division.
7. **Muscle group**: mean of its ranked exercises.
8. **Overall**: mean of the muscle groups trained so far.
9. **Unranked exercises**: no matching standard, uncertain mapping, unknown total load, non-comparable entry or no known body weight. They stay tracked with their reason.

Sets taken out of the ranking by hand (a set, a workout, an exercise or a muscle, see `docs/decisions.md`, 2026-11-22) are left out before step 1, as if they had never been logged. The steps themselves do not change.

## Rank scale

The scale is a data file, so changing it requires no code change. Two kinds are supported.

- **Percentile scale**: each rank owns a share of the population. Shares are normalized to 100 % because published shares are often rounded. An optional ceiling stretches the measured range, so setting it to the Elite percentile turns the Elite level into the top of the scale: `scale position = min(percentile, ceiling) / ceiling × 100`. The last rank has no points.
- **Level scale**: each Strength Level zone (below Beginner, Beginner, Novice, Intermediate, Advanced) is split into equal divisions along a straight line in the measured unit. Reaching Elite gives the top rank, which has no points.

## Rank history

History is recalculated from scratch, one snapshot per session date, using only the sets up to that date and the body weight of that date. A data correction therefore also corrects the past, and two runs on the same data give the same result.

## Weekly volume per muscle

Fractional sets per week: 1 for the target muscle and 0.5 for each assisting muscle (Pelland et al., 2024).

## Limits

- Strength Level data is self-reported, and its users are stronger than the general population (FAQ).
- The cable ratio (1:1 or 2:1) depends on the machine and is not modeled.
- Abdominal exercises tend to rank higher than others, for an unknown reason.

## Sources

- Strength Level, FAQ: https://strengthlevel.com/faq
- Strength Level, standards: https://strengthlevel.com/strength-standards
- Strength Level, data licensing: https://strengthlevel.com/data-licensing
- Epley, _Poundage Chart_, Boyd Epley Workout, Body Enterprises, 1985, as cited by Wikipedia, "One-repetition maximum": https://en.wikipedia.org/wiki/One-repetition_maximum
- Mayhew et al., 1995: https://acnpsearch.tweb-dev.unibo.it/singlejournalindex/597985
- Halperin et al., _Sports Medicine_, 2022: https://cris.iucc.ac.il/en/publications/accuracy-in-predicting-repetitions-to-task-failure-in-resistance-/
- Pelland et al., SportRxiv, 2024: https://sportrxiv.org/index.php/server/preprint/view/460
