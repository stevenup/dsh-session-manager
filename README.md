# Session manager

A DeepSeek Harness (DSH) plugin that adds session management and permanent deletion to the Web GUI.

## What it provides

- **Session manager** entry in the left sidebar navigation. It opens a panel listing stored sessions with title, workspace or directory, ID, last activity time, archived/pinned badges, and loaded/running state. The panel supports search, multi-select of inactive sessions, and deletion with confirmation.
- **Delete session…** item in each session row's context menu (right-click or the ellipsis button), with a confirmation dialog and error feedback.

## Usage

1. Open **Session manager** (会话管理) in the sidebar to review all visible sessions.
2. Select one or more inactive sessions and click **Delete selected**, or click **Delete** on a row.
3. Confirm in the dialog. The row disappears from the panel and the sidebar after deletion.

You can also right-click any session row in the sidebar and choose **Delete session…**.

## Installation

Requires DSH 0.3.0-rc.2 or a compatible newer version (`engines.dsh: ^0.3.0-rc.2`).

Clone this repository and add the folder as a local plugin from **Plugins → Add plugin**, or install it with `plugin_manager` using the directory as the target. The plugin has no runtime dependencies outside DSH.

## Behavior and limitations

- Deletion is **permanent and cannot be undone**. It removes the session-owned directory under the JSONL persistence root (all stored log generations and the lock file), clears workspace membership plus pin/archive entries, removes the projection-cache record, and notifies connected clients so the row disappears.
- **Loaded or running sessions are refused.** DSH's session controller keeps opened sessions resident for the lifetime of the Host process, so a session that is loaded in the current app run cannot be deleted safely. Restart DSH, then delete it from the Session manager panel.
- Sessions with active work or active schedule reminders are refused; stop that work first.
- Only the JSONL session persistence backend is supported. This desktop profile uses JSONL.
- Subagent and side-conversation sessions are hidden from the list, matching the sidebar.
- The plugin acts on the local profile only; the list and delete routes require the owner Peer.

To stop using it, disable or remove the bundle on the Plugins page.

## Development

No build step or external dependencies are needed. Run the tests with:

```sh
node --test tests/*.test.mjs
```
