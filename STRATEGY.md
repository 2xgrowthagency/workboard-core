# Strategy

## Vision

### What is this

Workboard Core is a shared way to hand work between people and AI agents. It
says what a brief, a handoff and a review must contain, so one person's agent
can start a job and someone else's can check or finish it.

2x Growth Agency maintains it for our own team. It's public so that anyone with
a GitHub account can use it without our tools or subscriptions. Point your agent
at this repository, name your board, and it sets up a private one for you.

### One language, any setup

A brief, a handoff, a review and a label mean the same thing on every board. One
shared glossary should settle what each term means, and your agent can explain
it in everyday words.

Everything else is up to each board's owner. A board should work on Windows or
Mac, with whichever agent, tools and subscriptions they have.

### Start simple

A new board needs a name and nothing else. One person can run it by hand. A team
adds independent review and supervision when it needs them. At 2x, one agent
builds and another reviews. That's how we work, not a requirement for using
Core.

### One job, done once

Look for an existing issue before opening another, and link an improvement to
the original. Jobs can run at the same time when they don't compete for the same
files, accounts or other resources. If that isn't clear, the second job waits.

Whoever starts a job says so in a comment on its issue, so a brief that arrives
twice isn't done twice. A teammate's agent can leave a brief on your board, and
nothing starts until you accept it.

### Checked means this version

A review counts only for the exact version it looked at. Earlier results can
show a reviewer where to look, but they don't count as a pass. On a board that
uses review, nobody reviews their own work. When a version, a permission or a
fact is missing, the check fails instead of guessing.

When there's no code to check, a link or picture of the result goes on the issue
before it closes.

### How Core changes

An improvement starts on someone's board and moves here when it solves a problem
other boards share. A fix for one person's setup stays on their board. What
moves here comes with a test or a made-up example, and nothing private. An
update checks that a board has the information it needs without replacing the
owner's own wording.

Updates are on by default, the way software updates work. A change to Core
itself applies to every board right away, so setups don't drift apart. When an
update reaches a board as a pull request, the owner accepts it first. A retired
part gets a notice and an end date. Then it goes, even if a board hasn't moved.

### What stays out

Core doesn't run agents. A board is a list until its owner connects one. Core
doesn't decide who may merge.

Each board keeps its own issues, people, tools, models and private settings.
Shared skills and company policies belong in a company's own handbook. Core can
use a made-up company as an example, but never requires one.

### Where we are today

As of December 2026, an agent can set up a private board from this repository's
link and a name. That board is run by hand. New boards follow published rules by
default. Existing boards can join in place with owner approval. Supervision
needs the longer setup guide. Automatic file updates remain off by default.
Core can check review receipts, overlapping jobs and whether a copy is up to date.

We haven't published a stable release or written the glossary. Some guides still
name a role after one product. Our automatic tests run only on Linux, so Windows
support is a goal, not a promise.

### Where we're headed

Someone outside 2x can set up a board from the link alone, on Windows or Mac.
They can hand work to a teammate whose board uses different tools. One glossary
settles what the terms mean. Every board stays on the current version of Core,
and a first stable release shows each owner what changed. Core's own checks
catch more mistakes, so agents have less to read.

### How to judge a change

A change fits when it makes work easier to hand over and works with different
computers, agents and subscriptions. It also leaves each owner in charge of
their own tools and settings.

Resist a change when it solves only one board's problem, requires a particular
tool or company, or makes starting harder. Resist it too when it lets an old
review count for a new version, or puts anything private in this public
repository.
