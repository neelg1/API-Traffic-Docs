# Eval app 2: Mealie

[Mealie](https://github.com/mealie-recipes/mealie) (AGPL-3.0), a self-hosted recipe manager (FastAPI + Nuxt), pinned to release **v3.31.0** by image digest (`sha256:97e21ac9…`, see [`compose.yml`](compose.yml)). The medium target: 285 operations with paging, search, filtering, and nested resources (households, groups, shopping lists, meal plans).

## Run it

Needs Docker Desktop running. From the repo root:

```
pnpm eval:mealie up     # pull (first time) and start; waits until the healthcheck passes
pnpm eval:mealie down   # stop and delete the data volume, so the next `up` starts fresh
pnpm eval:mealie spec   # save the running app's spec to eval/ground-truth/
```

Then open <http://localhost:9000> and log in with Mealie's default admin, `changeme@example.com` / `MyPassword`. A fresh instance first shows a setup wizard; its "I'm already set up" link skips it.

The first `up` downloads the image (about 370 MB). It runs in one container with SQLite, as in Mealie's own SQLite example, with a 1000 MB memory limit.

## Files

| File | Purpose |
| --- | --- |
| `run.sh` | Starts, stops, and saves the spec of the pinned image with Docker Compose |
| `compose.yml` | The Mealie service: image pinned by tag and digest, port 9000, sign-up allowed (so the recording covers it), API docs on |

Nothing is cloned or built: Mealie publishes a ready image. The default admin login is synthetic and local-only, and it appears in recordings by design.

## Things to know

- **No email.** SMTP isn't configured, so the recording skips forgot-password and invitation emails.
- **Non-admins get 403** from admin routes, but a token invalidated by a password change gets 401; the recording orders its calls so the 403 is stable.
- **Cookie auth:** Mealie accepts its session cookie as well as a bearer token, so an "anonymous" call from the page must also omit cookies.

## Updating the version

Change the image tag and digest in `compose.yml` together (`docker image inspect --format '{{index .RepoDigests 0}}' <image>` after a pull), then re-record and refresh the ground-truth spec, since scores are only comparable within one version.
