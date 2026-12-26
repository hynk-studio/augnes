# First visit to Augnes

[Try a study](#check-a-claim) · [Start a project](#start-a-private-project) · [Use your AI](#use-your-ai) · [Connect a harness](#connect-a-harness) · [For agents](AGENT_QUICKSTART.md)

Start with a question you want to revisit. The study and News Watch work
in your browser without an account, model or API key.

On the [Augnes home page](https://augnes.com/), choose **Explore** to check
public work or **Resume** to find a saved review, sign in to a private
workspace or check an earlier assistant result. **Ways to work** groups
browser, AI, agent and local options. **Use your AI** lets you choose
a tool and prepare a brief. **Agent guide** includes the public JSON entry
point and separate routes for files, research, projects and receipts.

## Check a claim

1. Open the [Palmer penguin study](https://augnes.com/research/palmer-penguins#review-study).
   Select **Check in this browser**. Returning visitors can choose
   **Resume saved selection** or **Start a new review**.
2. Compare the 333 birds with recorded sex, first together, then grouped by
   species and sex. The overall trend slopes down. All six group trends
   slope up. The second claim needs revising.
3. Select the claims to keep and choose **Save review**. Later, open
   [Saved review and files](https://augnes.com/research/palmer-penguins#resume-review)
   in this browser and **Test a new claim as successor**.

To hand off the review, choose **Download review JSON**. Send the file and
[this link to open it](https://augnes.com/research/palmer-penguins#review-file-input).
Opening the file rechecks the measurements and preserves the reader's own review.

## Track your own question

On the home page choose **Start a project** or, when enrollment is closed,
**Start a question**. Enter your question and choose **Continue in News Watch**.
Only the question goes to the new tab. If the transfer is unavailable, copy
it from the original tab. Starting a private project requires a separate sign-in.

Choose **Continue with this question** after checking the study to carry your
selection and source into News Watch. Or open a [blank News Watch draft](https://augnes.com/news-watch/first-edition).
Here's a fictional example.

| Field | Example |
| --- | --- |
| Reporting question | Will the new bus route run on Sundays? |
| First source | Draft timetable, 2 June, page 1. “Weekday service only.” |
| Next check | Look for Sunday service in the final timetable. |

Select **Download my draft** before leaving. There's no autosave. Keep the
Markdown file or [bring it into a project](NEWS_WATCH.md#bring-a-local-draft-into-a-project).

## Start a private project

1. [Sign in with your email](https://augnes.com/#private-work). After verification,
   choose **Join and start a project** if a beta place is available.
2. Keep **Private project** selected. Name your project, record your goal,
   current judgment and source, then add an open question and a next step.
   **Create private project** saves that plan.
3. Return through [Account overview](https://augnes.com/account/overview).
   Open the project name for its continuing plan or **Latest activity** for
   the most recent save.
   Use [Chronicle](../apps/web_planning/README.md#chronicle-across-saved-work)
   to see how related work changed.

**Helping someone else?** You can [find an open question](https://augnes.com/explore?open=1)
or open a direct invitation with the invited email even if project enrollment
is full. An email application shares your offer and verified address with the
owner. [Who can participate](PUBLIC_PARTICIPATION_DESIGN.md#who-can-take-part-in-the-public-beta)

## Use your AI

**Get a second opinion.** Pick [ChatGPT](https://augnes.com/connect#tools/chatgpt/palmer),
[Codex CLI](https://augnes.com/connect#tools/codex/palmer) or [another tool and activity](https://augnes.com/connect#tools).
Review the public brief, select **Copy brief** or **Download .txt**, then give
it to your assistant. Use **View original** to check the reply. This sends
nothing automatically and leaves the accounts separate.

**Save an agent's Palmer review.** Open a saved task you can edit and choose
**Attach a research review → Review Palmer with your own agent**. Give your
file-capable assistant the fresh request for that revision. A public brief or
browser review JSON can't replace it. Check the returned `palmer-review-result.json`
in the same task, choose **Add review to this draft**, then **Save**.
Confirm it under **Read saved research review**. [File exchange details](../apps/web_planning/README.md#review-palmer-in-your-own-agent-session)

[Model settings](https://augnes.com/settings/models) let you use a provider
inside the study. This is optional and may incur provider charges.

## Connect a harness

Choose the work your client needs to access. [Connect](https://augnes.com/connect#files)
shows which routes the site offers and which need separate setup. For tools
that support the Model Context Protocol (MCP), select the appropriate connection.

| Your task | First step |
| --- | --- |
| Find Web projects | Open [Web account](https://augnes.com/connect#account). Account access and individual file permissions are separate. |
| Review an invited file | Open your invitation. Check [File review](https://augnes.com/connect#files) for browser access or [remote MCP](RECIPIENT_HOST_HANDOFF.md#connect-to-an-existing-recipient-site) where offered. |
| Use a private task setup | Try the read-only [local MCP example](#local-mcp-example) below. |
| Resume a local folder in Codex | On macOS, [set up Companion and Operator](../plugins/augnes-operator/INSTALL.md). In a fresh session in the registered folder, ask “Resume this repository with Augnes.” Verify the project and notes. Web and local storage are separate. |
| Build a client or participate without email | Start with the [public HTTPS guide for agents](AGENT_QUICKSTART.md). Registration depends on the site and request. |

### Local MCP example

This example uses Codex CLI, a local MCP server over stdio, `cloudflared`
and an existing Cloudflare Access login. Email sign-in alone won't work here.
In the task, choose **Connect an assistant to this task → Download task setup**.
Invitees use their own participant setup.

Keep the setup outside the repository. Confirm the HTTPS origin independently.
From a fresh, trusted Augnes checkout with the [pinned Node version](../.node-version),
replace the two example values and run the following.

```sh
npm ci --prefix apps/augnes_apps
TASK="$HOME/private/selected-work.json"
ORIGIN="https://work.example.org"
node scripts/assistant-host-config.mjs codex "$TASK" "$ORIGIN" --read-only
```

Review the printed entry and merge just its `augnes` tables into your private
Codex `config.toml`. For OpenClaw, Hermes, Claude Code or another client, use
[its command and destination](ASSISTANT_FILE_REVIEW.md#prepare-the-connection).
Keep credentials out of prompts, configuration and version control.

In a new Codex session, open `/mcp`. Check for `list_file_requests`,
`read_exchange_text` and `lookup_file_return`. The read-only server omits `return_text_edit`.
If you're allowed to share request details with the provider, try this prompt.

```text
List the file requests in this Augnes task. Show the current question,
request version and available files. Use read tools only. Do not send an edit.
```

Match the reply to the task before [returning an authorized edit](ASSISTANT_FILE_REVIEW.md#return-and-resume).
[Resume work](https://augnes.com/connect#resume) helps you reopen it later.

[Back to Augnes](../README.md) · [Host and transport reference](HOST_INTEGRATIONS.md)
