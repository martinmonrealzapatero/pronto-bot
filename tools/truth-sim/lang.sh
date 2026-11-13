#!/bin/bash
# Real-model language check: each sentence goes through the app as user 101; a
# stand-in model (not the stub) answers the router. Results: category per sentence.
UID101=00000000-0000-4000-8000-000000000101
while IFS= read -r line; do
  [ -z "$line" ] && continue
  curl -s -X POST localhost:8001 -H "x-dev-user: $UID101" -H 'content-type: application/json' -d "$(python3 -c 'import json,sys;print(json.dumps({"action":"say","text":sys.argv[1]}))' "$line")" > /tmp/lang-out.json
  reply=$(python3 -c 'import json;d=json.load(open("/tmp/lang-out.json"));f=d.get("feed",[]);print((f[-1]["text"][:110].replace("\n"," ")+"  "+str([b["text"] for r in f[-1]["buttons"] for b in r][:3])) if f else d)')
  cat=$(psql -At -h /tmp -p 54329 -U postgres -d pronto -c "select props->>'category' from events e join participants p on p.id=e.participant_id where p.auth_user_id='$UID101' and event='free_text_request' order by at desc limit 1")
  echo "$line | $cat | $reply"
done < phrases.txt
