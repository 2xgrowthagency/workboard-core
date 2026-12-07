# Workboard Core Strategy

## Vision

*Draft based on the existing README.*

Workboard Core provides the shared filesystem and Git protocol, reusable
orchestration files, and capability status for Workboard deployments. New
Workboards build from Core and keep it as their upgrade source. Each deployment
owns its private project mappings, queue state, worker history, and credentials.

Workboard makes queue state visible, supports safe handoffs between humans and
agents, and lets workers run in parallel without duplicating work on the same
target. It requires proof before work is marked done and keeps a Git audit trail.

Source: [README overview](README.md#workboard-core),
[What this is](README.md#what-this-is), and [Why use it](README.md#why-use-it).
