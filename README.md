<div align="center">

<img src="docs/art/jarvis-orb.gif" width="180" alt="Jarvis, a glowing orb of light that ripples as it speaks">

<h1>Jarvis</h1>

<p><strong>Talk to your computer, and it talks back.</strong></p>

<p>Jarvis sees your screen, answers out loud, points at what you need, and works from your own notes.</p>

<p>
<img alt="Platforms" src="https://img.shields.io/badge/macOS%20%C2%B7%20Windows%20%C2%B7%20Linux%20(beta)-desktop-1f883d?style=flat-square">
<img alt="Models" src="https://img.shields.io/badge/Gemini%20%C2%B7%20Claude%20%C2%B7%20ChatGPT%20%C2%B7%20local-models-d97757?style=flat-square">
</p>

<p><a href="#what-it-does">What it does</a> · <a href="#install">Install</a> · <a href="#shortcuts">Shortcuts</a> · <a href="#models">Models</a> · <a href="#second-brain">Second brain</a> · <a href="#safety-and-privacy">Safety</a> · <a href="#credits">Credits</a></p>

</div>

<p align="center"><img src="docs/art/jarvis-shows-you-how.gif" width="49%" alt="Jarvis rings the button to click"> <img src="docs/art/jarvis-explains.gif" width="49%" alt="Jarvis sketches an answer on screen"></p>

## What it does

Hold two keys, ask a question, and let go. Jarvis can:

- **See and point:** look at your screen and ring the exact button you need.
- **Draw:** sketch an explanation right on top of what you're doing.
- **Remember:** keep track of facts, reminders and things you said you'd do.
- **Use your notes:** answer from a folder of your own files.
- **Get things done:** edit files, run commands and work in apps, once you allow it.
- **Work in the background:** hand longer jobs to an agent, or schedule them.

## Install

There are no ready-made downloads for this version yet, so you build it yourself.

**You need:**

- [Rust](https://rustup.rs) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)
- The Tauri command line tool: `cargo install tauri-cli --version "^2" --locked`
- [Node.js](https://nodejs.org) 22 or newer
- On Windows, [Git for Windows](https://git-scm.com/download/win). Run the commands below in **Git Bash**, not PowerShell.

**Then run:**

```bash
git clone https://github.com/harshapakki/jarvis-pc.git
cd jarvis-pc/showcase/tauri
(cd sidecar && npm ci && npm test)
./build.sh
```

The finished app or installer is in `src-tauri/target/release/bundle`. A setup guide opens the first time you start Jarvis.

## Shortcuts

| To | Mac | Windows |
| --- | --- | --- |
| Talk (hold) | `⌃` + `⌥` | `Ctrl` + `Alt` |
| Type a question (tap) | `⌥` + `⌘` | `Ctrl` + `Shift` |
| Show or hide Jarvis | `⌃` + `⌥` + `S` | `Ctrl` + `Shift` + `S` |
| Circle something on screen (hold, then move the mouse) | `⌃` + `⌘` | `Ctrl` + `Alt` |

You can change these on the panel's Shortcuts page.

## Models

Pick one on the panel's Model page:

| Model | What you need |
| --- | --- |
| Gemini | A free key from [Google AI Studio](https://aistudio.google.com/apikey) |
| Claude | A Claude subscription |
| ChatGPT | A ChatGPT subscription |
| Local | [Ollama](https://ollama.com) or [LM Studio](https://lmstudio.ai) on your computer |

### Local models

Choose a model that can see images and call tools, with a context of at least 32k. Small models, under about 8B, often point at the wrong place.

## Second brain

Your second brain is a folder of your own notes that Jarvis reads from. Choose an existing folder or create a new one in the panel:

```text
your-notes/
├── AGENTS.md      how Jarvis should use this folder, read at the start of every chat
├── _context/      what Jarvis should know, starting with index.md
├── _raw/          your source material, which Jarvis never edits
├── _research/     what Jarvis finds and writes for you
├── projects/      your projects, starting with index.md
└── .agents/       skills for this folder
```

## Safety and privacy

The powerful features are off until you turn them on:

| Setting | Default | What it means |
| --- | --- | --- |
| Allow File Edits & Commands | Off | Jarvis can't edit files, run commands or control apps |
| Skip Allow prompts | Off | With edits and commands on, risky steps ask you first |

These checks lower the risk, but they can't catch everything. Read each prompt before you allow it.

Jarvis has no analytics or telemetry. Your data goes only to the services you choose to use. [PRIVACY.md](PRIVACY.md) lists what is sent and where, and [SECURITY.md](SECURITY.md) covers security problems.

## Settings

Most settings are in the panel. To start from a file instead, copy one of these to `~/Jarvis/Data/settings.json`:

- [Classic](docs/settings.classic.example.json): type or talk, with any model
- [Live](docs/settings.live.example.json): a real-time voice conversation, using Gemini

Keys aren't kept in this file. Add them in the panel.

## Contributing

Bug reports, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

This project is inspired by, and built on, the work of others:

- **[Jarvis](https://github.com/EricTechPro/jarvis) by Eric Tech:** the version this one started from, including the second brain. The [Gemini Live Agents slides](slides/) are from Eric's DevFest Vancouver 2026 talk.
- **[Roamies](https://github.com/KenKaiii/Roamies) by Ken Kai:** the original app that Jarvis is a modified version of, and the art.
- **[gg-framework](https://github.com/KenKaiii/gg-framework) by Ken Kai:** the framework that runs the agent.

Other components and their licenses are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

<sub>Not affiliated with Marvel, Disney or Valve.</sub>
