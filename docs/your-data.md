# Your data

Liftrank ranks sets against reference data that each instance brings: the exercises it knows, the strength standards and the rank scale. This guide covers the usual tasks, all of them on the Data page. The columns of each file are in [Data formats](data-formats.md).

## What an instance needs

The ranking starts once four reference files are loaded:

- **Exercises** (`exercises.csv`): the catalog, with the muscle, the standard and the measure of each exercise.
- **Load rules** (`load-rules.csv`): how to read a logged load, for example adding the weight of the bar.
- **Empty weights** (`empty-weights.csv`): the weight of each piece of equipment the load rules add.
- **Rank scale** (`scale.json`): the ranks, from Iron 1 to Titan in the examples.

Three more are optional:

- **Exercise names** (`exercise-names.csv`): the link between the names an application writes and the exercises of the catalog. See [Linking exercise names](#linking-exercise-names).
- **Strength standards** (`thresholds.csv`) and **Level percentiles** (`percentile-anchors.json`), always together. Without them, no exercise is ranked. See [Strength standards](#strength-standards).
- **Body weights** (`profile.json`): dated body weights, also kept on the Settings page. Standards depend on body weight, so no exercise is ranked on a date before the first weight.

The `examples/` folder holds an invented version of each file. Two ways to start from it:

- **Files of one's own**: copy `examples/` to another folder, change the files, then send them in "Reference data" on the Data page.
- **On the site**: start the server with `LIFTRANK_EXAMPLES=1` (see [Hosting](hosting.md#settings)), which loads the examples into an empty database, then change them with "Edit".

Files can be sent one at a time, from any folder. Each one replaces only its own part of the data, and a file with a problem is refused alone while the others load.

## Strength standards

A rank compares a set with strength standards: for each body weight, the load, repetitions or time that each level takes. The repository ships none, because the standards used to build Liftrank cannot be redistributed. `examples/thresholds.csv` holds made-up values, enough to try the site but not to rank real training.

Standards can come from a file or be typed on the site:

- **From a file**: `thresholds.csv` holds one row per standard and body weight, and `percentile-anchors.json` the percentile of each level. Both are sent together.
- **By hand**: in "Strength standards", "+ Add" names a new standard, then "+ Add a weight" types its thresholds at one body weight. A standard with a single body weight is a draft: it shows a "Draft" badge and stays out of the ranking and of the download until its second weight. "Level percentiles" holds the percentiles.

An exercise uses a standard through the "Standard" field of its form in "Exercises". An exercise without a standard is listed as unranked. The way a set becomes a rank is in [Ranking method](methods.md).

## Importing sessions

"Sessions", at the top of the Data page, takes one CSV file in either format:

- **Hevy export**: the CSV export of workouts. The importer reads the export in French, where dates look like `1 nov. 2026, 11:26`, and in English, where they look like `1 Nov 2026, 11:26`. Exercise names follow that language too, and a set exported under another name is stored as a new set, so keep Hevy in the same language from one export to the next.
- **Liftrank CSV**: one row per set, for training noted by hand or converted from another application. [examples/liftrank-workouts.csv](../examples/liftrank-workouts.csv) shows the format.

A set is identified by its session start, exercise and set number, so a file can overlap the previous one: only new or changed sets change, and the same file imported twice changes nothing. A file with a problem changes nothing, and the message names its line.

## Linking exercise names

Each application names exercises its own way: Hevy writes `Bench Press (Barbell)` where the catalog says `Bench press`. A row of "Exercise names" links a name of one source to an exercise of the catalog. A name without a link is never matched by guesswork: its sets are imported but left out of the ranking, and the home page lists it under "Unknown exercises".

To link a name:

1. Open "Exercise names" on the Data page, or press "Link" beside the name on the home page. The names from sessions that lead to no exercise are listed under "To link".
2. "Link" opens the form with the source and the name filled in.
3. Pick the exercise, then "Save". The sets of that name are ranked at once.

When the exercise is missing from the catalog, add it first in "Exercises" with "+ Add": name, muscle, standard and measure.

## Editing by hand

Each tile of the Data page except "Body weights" has an "Edit" button. It opens a screen for that file, with the same checks as a file sent. Renaming an exercise, a standard or a piece of equipment that other rows use carries the new name to them after a confirmation, and deleting one is refused while something still uses it.

A file sent after hand edits is merged with them. Liftrank compares three versions: the last file loaded, the saved data and the file sent. A change made on one side only is taken. A value changed on both sides is a conflict, where "File" or "Your data" is picked. Nothing is saved before "Apply", and "Cancel" leaves the data as it was. The reasons are in [ADR 15](adr/0015-hand-edits-and-merge.md).

## The assistant

The assistant, opened by its icon beside the settings, answers questions about the training with an AI provider picked in "Access to the AI" on the Settings page (see [Hosting](hosting.md#settings-page)).

**What the provider receives**: the question, the conversation so far, and the figures the AI asks for to answer, such as ranks, sessions, records or body weights. It can read at most 12 times per question, and the line "Data read" under the answer names what was read. The username, the password, the logged-in devices, the backups and the table of strength standards are never sent. With a model at home, everything stays on the network.

**What it can change**: nothing without an approval. It can propose to add a body weight, to take sets out of the ranking, or to link an unknown exercise name. Each proposal is a card that shows the change and its effect on the current ranks. "Approve" saves it, and "Refuse" leaves the data as it is.

**What it costs**: the button beside the model shows how much of the conversation the AI holds, and its price. The price is the one the provider gives. Without it, the price is worked out from the rates typed on the Settings page, and shown as "about". These figures have limits:

- An answer stopped before its end is not fully counted, because the provider sends its count at the end.
- Providers charge less for text they have kept from the request before. The estimate ignores that, so it can be too high.
- The size a model can hold shows once its provider's list of models was opened. OpenAI does not give it.

## Getting files back

- **One file**: "Download" on a tile gives the file as saved, hand edits included, in the format it loads from. Sent back unchanged, it loads without a merge.
- **Everything**: "Download a backup" on the Settings page saves all the data, conversations with the assistant included, except the account and the API key, and "Restore a backup" brings it back. See [Backups](hosting.md#backups).
- **Body weights**: they are added, changed and deleted on the Settings page. A `profile.json` sent on the Data page adds its weights to those already kept.
