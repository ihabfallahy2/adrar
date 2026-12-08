#!/usr/bin/python3
"""A fake `gh` for the tests: serves JSON fixtures from $FAKE_GH_DIR and logs every call (argv plus the --body-file content)
to $FAKE_GH_DIR/calls.jsonl. It never talks to the network. FAKE_GH_FAIL=1 makes every call fail."""
import json
import os
import sys

d = os.environ["FAKE_GH_DIR"]
a = sys.argv[1:]
body = None
if "--body-file" in a:
    p = a[a.index("--body-file") + 1]
    body = open(p, encoding="utf-8").read()
with open(os.path.join(d, "calls.jsonl"), "a") as f:
    f.write(json.dumps({"argv": a, "body": body}) + "\n")
if os.environ.get("FAKE_GH_FAIL") == "1":
    sys.stderr.write("fake gh failure\n")
    sys.exit(1)


def out(name):
    with open(os.path.join(d, name), encoding="utf-8") as f:
        sys.stdout.write(f.read())


k = " ".join(a[:2])
j = a[a.index("--json") + 1] if "--json" in a else ""
if k == "pr view":
    # no_pr.txt (optional): branches that have no pull request
    if os.path.exists(os.path.join(d, "no_pr.txt")) and a[2] in open(os.path.join(d, "no_pr.txt")).read().split():
        sys.stderr.write("no pull requests found for branch \"%s\"\n" % a[2])
        sys.exit(1)
    out("pr_merge.json" if j.startswith("state,isDraft") else "pr_detail.json")
elif k == "issue view":
    with open(os.path.join(d, "issue_detail.json"), encoding="utf-8") as f:
        v = json.load(f)
    if a[2].isdigit() and int(a[2]) != v.get("number"):
        v = {**v, "number": int(a[2]), "title": "Issue " + a[2], "url": "https://github.com/o/r/issues/" + a[2]}
    sys.stdout.write(json.dumps(v))
elif k == "run view":
    out("run_log.txt" if "--log-failed" in a else "run_progress.json" if a[2] == "3" else "run.json")
elif k == "run list":
    out("runs.json")
elif k == "issue list":
    out("list_issue.json")
elif k == "pr list":
    if "statusCheckRollup" in j:   # the Flow tree's lanes (list_lanes.json, optional)
        out("list_lanes.json") if os.path.exists(os.path.join(d, "list_lanes.json")) else sys.stdout.write("[]")
    else:
        out("list_head.json" if "--head" in a else "list_pr.json")
elif k == "label list":
    out("labels.json")
elif k == "api graphql":
    out("repo.json")
elif k in ("issue create", "pr create"):
    print("https://github.com/o/r/" + ("issues" if a[0] == "issue" else "pull") + "/99")
else:
    pass
