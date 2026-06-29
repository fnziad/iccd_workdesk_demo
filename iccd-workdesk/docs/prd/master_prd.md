# ICCD WorkDesk Personal Project PRD

This document is a sanitized personal-project specification. It intentionally uses dummy employee names, dummy employee IDs, dummy branches, and generic organizational wording.

## Product Summary

ICCD WorkDesk is a workflow and analytics application for internal-control style task management. The project keeps the ICCD WorkDesk name as a portfolio/demo product, but the data model and seed data are synthetic.

## Core Users

- Super Admin
- ICCD Head
- Division Head
- Wing Head
- Employee

## Divisions And Wings

### Audit

- Risk-Based Internal Audit Wing
- Digital Audit Wing
- Special Review Wing
- IT Audit Wing
- Risk Monitoring Wing

### Compliance

- Policy Compliance
- Regulatory Response
- Technology Compliance

### Monitoring

- Monitoring Desk

## Task Types

- General Audit
- Team-Based Audit
- Investigation
- Compliance
- Monitoring

## Required Workflows

1. Authentication with session validation and role-based access.
2. Dashboard views scoped by hierarchy.
3. Task creation for one employee or multiple employees.
4. Team task support with one accountable team leader and multiple members.
5. Task detail timeline, progress updates, edit, complete, reopen, forward, reassign, subtasks, team membership, and partnership requests.
6. Private activity history scoped by hierarchy, with Super Admin visibility across the system.
7. Employee profiles with scoped visibility, workload, activity, and KPI analytics.
8. Notifications for assignments, updates, workflow changes, deadlines, and report readiness.
9. Reports and KPI snapshots using dummy/sample data.
10. File attachments with authorization, safe filenames, and storage limits.
11. Recycle bin, restore, and permanent delete for authorized users.
12. Backup/storage operations for demo deployment.

## Dummy Seed Accounts

All local seed accounts use password `Password123!`.

| Purpose | Employee ID | Role |
| --- | --- | --- |
| Full admin panel testing | `ADMIN-001` | `SUPER_ADMIN` |
| ICCD-wide leadership testing | `ICCD-001` | `ICCD_HEAD` |
| Audit division testing | `AUD-HEAD` | `AUDIT_HEAD` |
| Compliance division testing | `COM-HEAD` | `COMPLIANCE_HEAD` |
| Monitoring division testing | `MON-HEAD` | `MONITORING_HEAD` |

## Data Privacy Rule

No real company documents, employee directories, phone numbers, emails, branch lists, regulatory letters, database dumps, generated backups, or production-like personal data should be committed to this repository.
