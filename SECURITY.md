# Security policy

adrar controls coding agents on your machine, so security reports are welcome and handled with priority.

## Supported versions

Only the latest release receives security fixes.

## Reporting a vulnerability

Please **do not open a public issue**. Report it privately through GitHub: on the repository page, open
**Security → Report a vulnerability**. Include what you found, how to reproduce it and the version you used.

You will get an answer within a week. Once a fix is ready it is released and the advisory is published, crediting
you unless you prefer otherwise.

## Scope

Especially relevant:

- the access token and the login cookie;
- the Host and Origin checks, the JSON content-type requirement and the loopback default;
- the confirmation required for write actions (agents, GitHub);
- runners, automations and anything that reaches another machine;
- extensions and uploaded files.

Out of scope: problems that need an attacker who already controls your user account, and the behaviour of the
agent CLIs themselves (report those to their vendors).
