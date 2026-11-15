#!/bin/bash
# Accounts at four life stages, from the hidden-kitchen simulation.
# After each run, the 40 people (auth ids ...01xx) are moved to another range
# so the next run's clean-up doesn't delete them: day1 -> 05xx, day14 -> 02xx,
# day30 -> 03xx, day90 -> 04xx.
cd /home/claude/simenv/truth
move() {
  psql -q -h /tmp -p 54329 -U postgres -d pronto -c "
    delete from participants where auth_user_id::text ~ '^00000000-0000-4000-8000-0000000$1[0-9][0-9]\$';
    update participants set
      auth_user_id = ('00000000-0000-4000-8000-0000000$1' || right(auth_user_id::text, 2))::uuid,
      telegram_user_id = telegram_user_id + $1 * 1000000, telegram_chat_id = telegram_chat_id + $1 * 1000000,
      code = upper(substr(md5(random()::text), 1, 4))
    where auth_user_id::text ~ '^00000000-0000-4000-8000-0000000001[0-9][0-9]\$';"
}
DAYS=1  SCRIPT_SRC=/home/claude/simenv/truth/chaos.ts ./go.sh ui-d1 501;  move 005
DAYS=14 SCRIPT_SRC=/home/claude/simenv/truth/chaos.ts ./go.sh ui-d14 502; move 002
DAYS=30 SCRIPT_SRC=/home/claude/simenv/truth/chaos.ts ./go.sh ui-d30 503; move 003
DAYS=90 SCRIPT_SRC=/home/claude/simenv/truth/chaos.ts ./go.sh ui-d90 504; move 004
echo STAGES DONE
