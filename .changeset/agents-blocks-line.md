---
'contentbit': patch
---

`contentbit agents` and `init` write the line about typed blocks for every project that defines blocks, as `check` decides it: its config names a `registry` or sets `genericBlocks: true`. A project that used the generic blocks without a registry got no word about blocks, while `check` reported their findings. The line sends the agent to `contentbit-guide.md` when the project has it, and otherwise to `contentbit instructions`, which prints the guide, where it named `contentbit-guide.md` even when no such file existed. Run `contentbit agents` again to refresh the guidance in such a project.
