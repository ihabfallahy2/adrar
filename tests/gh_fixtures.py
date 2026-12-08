"""Fixtures for the fake `gh` shared by the Python tests and the browser check."""
import json
import os
import shutil
from pathlib import Path

HERE = Path(__file__).resolve().parent


def iso(secs_ago):
    import time
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - secs_ago))


def write_fixtures(d):
    d = Path(d)
    d.mkdir(parents=True, exist_ok=True)
    w = lambda n, v: (d / n).write_text(v if isinstance(v, str) else json.dumps(v))   # noqa: E731
    w("issue_detail.json", {
        "number": 21, "title": "Workbench panel: tabs", "state": "OPEN", "author": {"login": "octo-dev"}, "createdAt": iso(86400 * 3),
        "updatedAt": iso(600), "closedAt": None,
        "labels": [{"name": "enhancement", "color": "a2eeef"}, {"name": "ui", "color": "d876e3"}],
        "assignees": [{"login": "octo-dev"}], "milestone": {"title": "v0.2", "number": 2},
        "body": "## Goal\n\nShow **tabs** in the panel.\n\n- Changes\n- GitHub\n\nCloses #19 and see #7.\n\n<script>alert(1)</script>\n[docs](https://example.com)",
        "comments": [{"author": {"login": "ana"}, "createdAt": iso(7200), "body": "Looks good, `LGTM`.", "url": "https://github.com/o/r/issues/21#c1"},
                     {"author": {"login": "bo"}, "createdAt": iso(3600), "body": "Can we also add **diff**?", "url": None}],
        "url": "https://github.com/o/r/issues/21", "closedByPullRequestsReferences": [{"number": 4705, "url": "https://github.com/o/r/pull/4705"}]})
    w("pr_detail.json", {
        "number": 4705, "title": "Add workbench panel", "state": "OPEN", "isDraft": False, "author": {"login": "octo-dev"}, "createdAt": iso(7200),
        "updatedAt": iso(300), "closedAt": None, "mergedAt": None, "labels": [{"name": "ui", "color": "d876e3"}], "assignees": [], "milestone": None,
        "body": "Adds a tabbed panel.\n\nCloses #21", "mergeable": "MERGEABLE", "reviewDecision": "REVIEW_REQUIRED",
        "comments": [{"author": {"login": "ana"}, "createdAt": iso(600), "body": "Nice!", "url": None}],
        "reviews": [{"author": {"login": "ana"}, "state": "COMMENTED", "submittedAt": iso(900), "body": "A few nits."}],
        "files": [{"path": "ui/app.js", "additions": 20, "deletions": 3}, {"path": "README.md", "additions": 3, "deletions": 0}],
        "commits": [{"oid": "abcdef1234", "messageHeadline": "Add panel", "committedDate": iso(7000), "authors": [{"login": "octo-dev"}]}],
        "statusCheckRollup": [{"name": "build", "status": "COMPLETED", "conclusion": "SUCCESS", "detailsUrl": "https://github.com/o/r/actions/runs/1"},
                              {"name": "lint", "status": "COMPLETED", "conclusion": "FAILURE", "detailsUrl": "https://github.com/o/r/actions/runs/2"}],
        "closingIssuesReferences": [{"number": 21, "url": "https://github.com/o/r/issues/21"}], "baseRefName": "main", "headRefName": "feat",
        "additions": 23, "deletions": 3, "changedFiles": 2, "url": "https://github.com/o/r/pull/4705"})
    w("pr_merge.json", {"state": "OPEN", "isDraft": False, "mergeable": "MERGEABLE",
                        "statusCheckRollup": [{"name": "build", "status": "COMPLETED", "conclusion": "SUCCESS"}]})
    w("run.json", {
        "databaseId": 2, "name": "CI", "displayTitle": "Add panel", "status": "completed", "conclusion": "failure", "url": "https://github.com/o/r/actions/runs/2",
        "createdAt": iso(3600), "startedAt": iso(3590), "updatedAt": iso(3500), "event": "push", "headBranch": "feat", "attempt": 1,
        "jobs": [{"databaseId": 11, "name": "build", "status": "completed", "conclusion": "success", "startedAt": iso(3590), "completedAt": iso(3560),
                  "url": "https://github.com/o/r/actions/runs/2/job/11",
                  "steps": [{"number": 1, "name": "Set up job", "status": "completed", "conclusion": "success", "startedAt": iso(3590), "completedAt": iso(3588)}]},
                 {"databaseId": 12, "name": "lint", "status": "completed", "conclusion": "failure", "startedAt": iso(3560), "completedAt": iso(3500),
                  "url": "https://github.com/o/r/actions/runs/2/job/12",
                  "steps": [{"number": 1, "name": "Checkout", "status": "completed", "conclusion": "success", "startedAt": iso(3560), "completedAt": iso(3550)},
                            {"number": 2, "name": "Run ruff", "status": "completed", "conclusion": "failure", "startedAt": iso(3550), "completedAt": iso(3500)},
                            {"number": 3, "name": "Upload", "status": "in_progress", "conclusion": "", "startedAt": iso(3500), "completedAt": "0001-01-01T00:00:00Z"}]}]})
    w("run_progress.json", {
        "databaseId": 3, "name": "Deploy", "displayTitle": "Deploy main", "status": "in_progress", "conclusion": "", "url": "https://github.com/o/r/actions/runs/3",
        "createdAt": iso(120), "startedAt": iso(110), "updatedAt": iso(5), "event": "push", "headBranch": "main", "attempt": 1,
        "jobs": [{"databaseId": 21, "name": "deploy", "status": "in_progress", "conclusion": "", "startedAt": iso(110), "completedAt": "0001-01-01T00:00:00Z",
                  "url": "https://github.com/o/r/actions/runs/3/job/21",
                  "steps": [{"number": 1, "name": "Build", "status": "completed", "conclusion": "success", "startedAt": iso(110), "completedAt": iso(60)},
                            {"number": 2, "name": "Publish", "status": "in_progress", "conclusion": "", "startedAt": iso(60), "completedAt": "0001-01-01T00:00:00Z"}]}]})
    w("runs.json", [{"databaseId": 2, "name": "CI", "status": "completed", "conclusion": "failure", "url": "https://github.com/o/r/actions/runs/2", "createdAt": iso(3600), "event": "push", "headBranch": "feat"},
                    {"databaseId": 3, "name": "Deploy", "status": "in_progress", "conclusion": "", "url": "https://github.com/o/r/actions/runs/3", "createdAt": iso(120), "event": "push", "headBranch": "main"}])
    w("run_log.txt", "lint\tRun ruff\t2026-01-01T10:00:00.1234567Z \x1b[31;1merror:\x1b[0m unused import `os`\n"
                     "lint\tRun ruff\t2026-01-01T10:00:00.2000000Z   --> app.py:3:8\n"
                     "lint\tRun ruff\t2026-01-01T10:00:01.0000000Z ##[error]Process completed with exit code 1.\n")
    w("list_issue.json", [{"number": 21, "title": "Workbench panel: tabs", "state": "OPEN", "labels": [{"name": "enhancement", "color": "a2eeef"}],
                           "assignees": [{"login": "octo-dev"}], "author": {"login": "octo-dev"}, "updatedAt": iso(600), "url": "https://github.com/o/r/issues/21"},
                          {"number": 19, "title": "Crash on empty history", "state": "OPEN", "labels": [], "assignees": [], "author": {"login": "ana"},
                           "updatedAt": iso(86400), "url": "https://github.com/o/r/issues/19"}])
    w("list_pr.json", [{"number": 4705, "title": "Add workbench panel", "state": "OPEN", "isDraft": False, "author": {"login": "octo-dev"}, "labels": [],
                        "assignees": [], "updatedAt": iso(600), "reviewDecision": "", "url": "https://github.com/o/r/pull/4705"}])
    w("list_head.json", [])
    w("labels.json", [{"name": "bug", "color": "d73a4a"}, {"name": "enhancement", "color": "a2eeef"}, {"name": "ui", "color": "d876e3"}])
    w("repo.json", {"data": {"repository": {
        "nameWithOwner": "o/r", "description": "A demo repository", "url": "https://github.com/o/r", "isPrivate": True, "stargazerCount": 42,
        "defaultBranchRef": {"name": "main", "target": {"history": {"nodes": [
            {"oid": "1234567890", "messageHeadline": "Fix thing", "committedDate": iso(1800), "author": {"name": "Octo", "user": {"login": "octo-dev"}}},
            {"oid": "abcdef0000", "messageHeadline": "Add thing", "committedDate": iso(9000), "author": {"name": "Ana", "user": None}}]}}},
        "refs": {"nodes": [{"name": "main", "target": {"committedDate": iso(1800)}, "associatedPullRequests": {"nodes": []}},
                           {"name": "feat", "target": {"committedDate": iso(300)}, "associatedPullRequests": {"nodes": [{"number": 4705, "url": "https://github.com/o/r/pull/4705"}]}}]},
        "releases": {"nodes": [{"name": "v1.2.0", "tagName": "v1.2.0", "publishedAt": iso(86400 * 2), "isPrerelease": False, "url": "https://github.com/o/r/releases/tag/v1.2.0"}]},
        "milestones": {"nodes": [{"title": "v0.2", "number": 2, "dueOn": None, "url": "https://github.com/o/r/milestone/2",
                                  "openIssues": {"totalCount": 3}, "closedIssues": {"totalCount": 7}}]}}}})
    shutil.copy(HERE / "fake_gh.py", d / "gh")
    os.chmod(d / "gh", 0o755)
    return d
