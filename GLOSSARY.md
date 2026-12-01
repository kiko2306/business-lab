# Homelab Management

A dashboard that runs a self-hosted app stack on one host and manages who can use it.

## Language

**Webmaster**:
The role that holds every capability in the dashboard. The first account created on a fresh host is always a **Webmaster**.
_Avoid_: Admin, superuser, owner

**Authelia admin**:
The oldest **Webmaster** by creation date, the one account treated as the administrator inside Authelia when several **Webmasters** exist.
_Avoid_: Main admin, primary admin
