# Claude Agent Guidelines for PaceWise

This repository enforces a strict **Multi-Agent Coordination Architecture**.

Before taking any action, you MUST review:
1. **[AGENTS.md](AGENTS.md)**: Team Topology, Exclusive File Ownership Table, and Non-Negotiable Project Constraints.
2. **[agent_talk/](agent_talk/README.md)**: Asynchronous Blackboard Logs.

### Core Working Rules:
- **Determine Your Assigned Role:** Check which role you are acting as (`Agent-1` through `Agent-5`).
- **Read-Before-Work:** Read `agent_talk/AGENT_1_LEAD.md` and relevant partner logs before touching code.
- **Exclusive File Ownership:** You may ONLY edit files inside your designated ownership zone.
- **Append-After-Change:** Append a timestamped entry to your own assigned log file in `agent_talk/` after making changes.
- **Build & Verification Gate:** Always verify `npm run build` and `npx vitest run` before completing a turn.
