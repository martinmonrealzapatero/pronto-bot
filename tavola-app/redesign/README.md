# How to run the Tavola redesign in Claude Code

1. **Get the latest code on your Mac.** In Terminal, inside your Project Tavola folder:
   ```bash
   git fetch origin
   git checkout principles-and-app
   git pull
   ```
   If git says you have local changes, stop and ask the lead before doing anything else.
2. **Start Claude Code** in that folder: type `claude` and press Enter.
3. **Paste the prompt.** Open `tavola-app/redesign/PROMPT.md`, copy everything below its first line,
   and paste it into Claude Code.
4. **Approve the design plan.** Claude Code will first show you colours, fonts and rough layout
   sketches. Say what you like and don't like before it starts building.
5. **Say yes or no to installs.** It may ask to install one or two small packages (for gradients,
   blur or a font). Saying yes is fine.
6. **Check the screenshots** it shows you at the end. When you're happy, tell it to publish
   (the steps are in the prompt).

Files in this folder:
- `PROMPT.md`: what to paste into Claude Code.
- `DESIGN-BRIEF.md`: the design direction and what the reference site (fermata.ae) does.
