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

Requires DSH 0.3.0-rc.2 or a compatible 0.4.x version (`engines.dsh: ^0.3.0-rc.2 || ^0.4.0-rc.2`).

Clone this repository and add the folder as a local plugin from **Plugins → Add plugin**, or install it with `plugin_manager` using the directory as the target. The plugin has no runtime dependencies outside DSH.

## Behavior and limitations

- Deletion is **permanent and cannot be undone**. On DSH 0.4+, it uses the official `workspaceRegistry.deleteSession()` path, which also removes the session's subagent and side-conversation descendants and releases its persistence locks. On DSH 0.3 it removes the session-owned JSONL directory directly. Both paths clear workspace membership, pin/archive entries, and the projection-cache record, then notify connected clients so the row disappears.
- **Running sessions are refused.** A session whose Agent is currently running a turn cannot be deleted; stop its current turn first. Loaded idle sessions are supported on DSH 0.4: the plugin releases the live Agent (closing its write handle and detaching its Session) before invoking the official `workspaceRegistry.deleteSession()` deletion path. On DSH 0.3 a loaded session still requires a DSH restart before deletion.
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
