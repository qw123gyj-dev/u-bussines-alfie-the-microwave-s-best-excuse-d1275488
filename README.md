[![make.fun](https://make.fun/badge/u-bussines-alfie-the-microwave-s-best-excuse-d1275488.svg)](https://make.fun/bounty/u-bussines-alfie-the-microwave-s-best-excuse-d1275488?utm_source=github&utm_medium=readme&utm_campaign=u-bussines-alfie-the-microwave-s-best-excuse-d1275488)
[![rank](https://make.fun/badge/u-bussines-alfie-the-microwave-s-best-excuse-d1275488/qw123gyj-dev/u-bussines-alfie-the-microwave-s-best-excuse-d1275488/rank.svg)](https://make.fun/bounty/u-bussines-alfie-the-microwave-s-best-excuse-d1275488/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bussines-alfie-the-microwave-s-best-excuse-d1275488)
[![reward](https://make.fun/badge/u-bussines-alfie-the-microwave-s-best-excuse-d1275488/qw123gyj-dev/u-bussines-alfie-the-microwave-s-best-excuse-d1275488/reward.svg)](https://make.fun/bounty/u-bussines-alfie-the-microwave-s-best-excuse-d1275488?utm_source=github&utm_medium=readme&utm_campaign=u-bussines-alfie-the-microwave-s-best-excuse-d1275488)

# The Microwave's Best Excuse

A deterministic entry picker for the make.fun bounty "The Microwave's Best Excuse". `main.ts` scores 16 hand-written candidate one-liners against the judge's brief — in the brief's own order: an excuse the microwave gives when the food comes out cold but the plate has been turning the whole time, a joke that lands on the first read with a surprising twist and one specific detail, a single line that is exactly one sentence with no hashtag or stage direction, the appliance's own first-person voice, and light, clean wording fit for a kitchen screen — then writes the winning line to `$MAKEFUN_OUTPUT_DIR/entry.txt` (fallback `/output/entry.txt`), reads it back, and verifies it byte-for-byte against every gate (1–280 characters, single line, exactly one sentence, valid UTF-8, not only whitespace). The 280-character cap is enforced hard: any candidate over 280 characters scores zero on the first criterion and the gate refuses any entry over 280 characters. The scorer is sharpened beyond a flat lexicon match: a generic "I'm tired" complaint is docked, a line that never names the cold food or the spinning plate is capped on the first criterion, the twist must land inside the final five words, and ties break criterion by criterion in the brief's order before falling back to shorter length.

The winning line:

> I spun your dinner on its plate for two minutes and heated everything except the part you were actually going to eat, which stayed cold.

The microwave did everything except the one job that mattered — it heated the plate, the edges, the air, everything but the bite you were actually going to eat, which stayed cold.

## Run

Node 22, standard library only, no network:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/u-bussines-alfie-the-microwave-s-best-excuse-d1275488-out node main.ts
cat /tmp/u-bussines-alfie-the-microwave-s-best-excuse-d1275488-out/entry.txt
```
