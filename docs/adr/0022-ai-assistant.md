# 22. An AI assistant reads the data and proposes changes

- **Date**: 2027-01-01
- **Status**: accepted

## Context

An assistant that explains the ranks needs an AI provider, which receives some training data and bills each request. OpenAI's documentation, read on 2027-01-01, limits its recent models to its Responses API when they both reason and call tools, while most other providers copy its older Chat Completions API.

## Decision

**Providers.** Three adapters share one interface: Anthropic, OpenAI through Responses, and any provider compatible with Chat Completions, such as Mistral, OpenRouter or a model at home with Ollama. They use the two official libraries, `@anthropic-ai/sdk` and `openai`. Conversations are stored in a format that belongs to no provider.

**Key.** The API key is typed on the settings page and encrypted in the database with AES-256-GCM. The secret is a file Liftrank creates beside the database, `<database>.key`, readable only by the account that runs the server. Only the last four characters of the key are shown again, and another provider or address asks for a new one. Backups leave it out, and a restore keeps the one of the instance.

**What is sent.** Each question sends the instructions of the assistant and the text of the conversation, with a note on each chart and card it showed. The AI then asks for what it needs through tools that read the figures of the pages, at most 12 times per question. The first question and its answer are sent once more to get a title. The username, the password, the devices, the backups and the raw standards are never sent. OpenAI is asked to store nothing. A line under each answer names what was read.

**Changes.** The AI writes nothing by itself. A tool can propose three changes: adding a body weight, taking sets out of the ranking, linking an unknown exercise name. The app writes a card from the change itself, with its effect on the current ranks, and saves it once the user approves that card. If the data has changed since the card was shown, nothing is saved and the card is shown again. Erasing data, restoring a backup, editing reference data other than that link, and changing the account or the key stay out of its reach.

**Display.** The server turns the answer into HTML, where HTML, images and links written by the AI stay text, because a link or an image could carry data to another site.

**Exception to [ADR 17](0017-server-rendered-pages.md).** While an answer is being written, `/assistant/:id/live` returns only that answer. The components of the page draw it, so there is no second rendering to keep in step.

## Rejected

- Anthropic and Responses only, or Anthropic and Chat Completions only, which leave out Gemini or the recent OpenAI models.
- One library for every provider, or requests written by hand.
- The key in clear, because each copy of the database file would hold it, or a secret set by hand in the configuration.
- All the data sent with each question.
- Charts drawn freely by the AI.

## Consequences

- A copy of the database file without its `.key` file asks for the API key again.
- The conversations join the backups and are erased with the sessions, because they quote them.
- A new kind of change needs its own tool and its own card.
- The two libraries add about 71 MB to the installed dependencies.
