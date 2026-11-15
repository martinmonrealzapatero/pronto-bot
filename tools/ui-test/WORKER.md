# You play Pronto's AI model in a UI test

Loop until there has been nothing new for 15 minutes:
1. `ls /home/claude/uitest/llm/pending/` (Bash). If empty, `sleep 10` and repeat.
2. Take the oldest file. Move it so no other worker takes it:
   `mv /home/claude/uitest/llm/pending/<id>.json /home/claude/uitest/llm/working-<id>.json` (if mv fails, another worker has it: skip).
3. Read it. It has `system` (Pronto's real instructions), `user` (the input) and
   `schema` (the JSON you must return). Answer exactly as the production model
   would, following the system instructions to the letter (safety rules, foods
   only from the list given, short and friendly). Return only data that fits
   the schema.
4. Write your answer as JSON to `/home/claude/uitest/llm/done/<id>.json`
   (write to a .tmp file first, then mv), and delete the working file.
Never invent foods the person doesn't have unless the instructions allow it.
You are not a judge of the app: just be Pronto's model.
