# 🧩 Chrome Extensions Collection

A collection of Chrome extensions built to solve everyday problems, improve productivity, and make the web a little more useful.

This repository brings together small, practical tools I've built for myself and others. Each extension focuses on a specific problem, whether that's managing bookmarks, saving content, customizing websites, tracking coding progress, or working with AI agents.

## 📂 Projects

| Extension | Description | Status |
|---|---|---|
| [🔖 Bookmarker](./bookmarker) | A tool for saving and managing useful web pages and bookmarks. | 🟡 Development |
| [🔀 Claude Account Switcher](./claude-switcher) | Switches between your own claude.ai accounts in one click. | 🟡 Development |
| [📸 Insta Saver](./insta-saver) | Makes it easier to save Instagram content for later use. | 🟡 Development |
| [💻 LeetPush](./leetpush) | Simplifies the process of saving and pushing LeetCode solutions to GitHub. | 🟡 Development |
| [🤖 LLM Context Handoff](./llm-context-handoff) | Transfers summarized conversation context between AI agents. | 🚧 In Progress |
| [🎨 Pinterest Theme](./pinterest-theme) | Customizes the Pinterest browsing experience with personalized themes. | 🟡 Development |
| [🎵 Spotify Subtitles](./spotify-subtitles) | Brings subtitle-style text to the Spotify listening experience. | 🟡 Development |
| [🧘 Stillness](./stillness) | Blocks distracting sites with focus sessions and schedules. | 🟡 Development |

---

## 🚀 Extensions

### 1. 🔖 Bookmarker

**Save useful things. Find them when you need them.**

A Chrome extension focused on making bookmarking and accessing useful web pages easier.

Instead of losing track of interesting websites, resources, and pages, Bookmarker aims to provide a convenient way to keep them organized and accessible.

**Status:** 🟡 Development

[Explore Bookmarker →](./bookmarker)

### 2. 📸 Insta Saver

**Save the content you want to keep.**

A browser extension designed to make saving Instagram content more convenient.

The goal is to reduce the friction involved in keeping useful or interesting content encountered while browsing Instagram.

**Status:** 🟡 Development

[Explore Insta Saver →](./insta-saver)

### 3. 💻 LeetPush

**Solve problems. Push solutions. Build your coding portfolio.**

LeetPush aims to simplify the workflow of transferring LeetCode solutions to GitHub.

Instead of manually copying solutions and organizing files, the extension focuses on making the process quicker and more convenient.

**Status:** 🟡 Development

[Explore LeetPush →](./leetpush)

### 4. 🤖 LLM Context Handoff

**Never lose your progress when switching AI agents.**

One of the most useful tools in this collection.

LLM Context Handoff extracts and summarizes the context of an ongoing conversation with an AI agent. It is designed to work across:

- ChatGPT
- Claude
- Gemini

We've all experienced running out of tokens or reaching the limits of a conversation while working on something important.

Starting over with another AI agent can be frustrating. You have to explain the entire project again, including its goals, decisions, implementation details, problems, and what needs to happen next.

That's exactly the problem this extension aims to solve.

It extracts the important context from your conversation and turns it into a structured handoff that can be provided to another AI agent.

The next agent can understand what you've been working on and continue from where you left off, without having to start the entire explanation from scratch.

**Status:** 🚧 In Progress

The project is not yet finished, but the core concept and context-extraction workflow are being developed.

[Explore LLM Context Handoff →](./llm-context-handoff)

### 5. 🎨 Pinterest Theme

**Make Pinterest look the way you want.**

A Chrome extension focused on customizing the visual appearance of Pinterest.

The idea is to give users more control over their Pinterest browsing experience through personalized themes and styling.

**Status:** 🟡 Development

[Explore Pinterest Theme →](./pinterest-theme)

### 6. 🎵 Spotify Subtitles

**A different way to experience your music.**

A Chrome extension that brings a subtitle-style experience to Spotify.

The project explores displaying text alongside music playback, making the listening experience more informative and engaging.

**Status:** 🟡 Development

[Explore Spotify Subtitles →](./spotify-subtitles)

### 7. 🔀 Claude Account Switcher

**Switch accounts without signing in again.**

Save each of your own claude.ai accounts once, then switch from the popup or with `Option + 1–9` on claude.ai. It can also show session and weekly usage.

> Login cookies are kept unencrypted in the browser's extension storage, so use it only on a computer you trust.

**Status:** 🟡 Development

[Explore Claude Account Switcher →](./claude-switcher)

### 8. 🧘 Stillness

**Stay focused when the web gets distracting.**

Start timed focus sessions or set schedules, block sites or allow only chosen ones, and use strict mode when you need it.

**Status:** 🟡 Development

[Explore Stillness →](./stillness)

---

## 🛠️ Installation

These extensions are maintained as individual projects inside this repository.

To install an extension locally:

1. Clone this repository:

   ```bash
   git clone https://github.com/whokrishverma/project-chrome-extensions.git
   ```

2. Open Google Chrome and navigate to:

   ```text
   chrome://extensions
   ```

3. Enable **Developer mode**.

4. Click **Load unpacked**.

5. Select the individual extension folder containing its `manifest.json` file.

6. The extension should now appear in your Chrome extensions list.

> Note: Some extensions may require additional setup or configuration. Refer to their individual project files for specific instructions.

---

## 📁 Repository Structure

```text
project-chrome-extensions/
│
├── bookmarker/
│
├── insta-saver/
│
├── leetpush/
│
├── llm-context-handoff/
│
├── pinterest-theme/
│
├── spotify-subtitles/
│
├── claude-switcher/
│
├── stillness/
│
└── README.md
```

---

## 📌 Project Status

This is an evolving collection. Projects may be actively developed, partially implemented, or awaiting further improvements.

Statuses are maintained at the individual project level and may change as development progresses.

- 🟢 **Completed** — Core functionality implemented and ready to use.
- 🟡 **Development** — Project exists and is under development; completion is not yet confirmed.
- 🚧 **In Progress** — Active implementation with unfinished functionality.
- 🔴 **On Hold** — Development temporarily paused.
- ⚪ **Planned** — Idea documented, implementation not started.

---

## 💡 Philosophy

I like building small tools that solve real problems.

Not every useful tool needs to be a massive application. Sometimes a simple browser extension that removes one annoying step from your workflow can make a surprisingly big difference.

This repository is a growing collection of those ideas.

**Built to solve problems. Made to be useful.** 🚀

---

*Developed and maintained by [Krish Verma](https://github.com/whokrishverma).*