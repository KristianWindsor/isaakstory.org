# Checks and deployment

## Checks

Every pull request against `main`, even one that only touches docs, runs `.github/workflows/pull-request.yml`. Its one check is named **`PR check`**. It never deploys, uses no secrets, and can only read the repository. It runs the same command you can run yourself:

```sh
scripts/check.sh
```

The command needs Bash, Git, PHP and curl. It checks:

- the syntax of every tracked PHP file
- whitespace in the changed lines, leaving Markdown's trailing spaces alone because they can be line breaks
- the main routes, on a temporary local server: the home page, both galleries, a chapter, the stylesheet, a redirect and a removed chapter, with no PHP errors along the way

It doesn't build the Docker image, and it can't show that a chapter is readable: a script from a CDN renders the text in the browser.

## What deploys

A push to `main`, including a merge, runs `.github/workflows/build-and-deploy.yml` if at least one changed file is in its `paths` list. Everything else in the push is ignored, so a mixed change still deploys.

| Changed | Deploys | Why |
|---|---|---|
| `website/**` | Yes | Copied into the image |
| `Dockerfile`, `Dockerfile.dockerignore`, `.dockerignore` | Yes | They define the image (the ignore files don't exist yet) |
| `.github/workflows/build-and-deploy.yml` | Yes | It sets the platforms, tags and rollout, so a mistake shows up right away and not with the next chapter |
| `k8s/**` | No | The workflow never applies it (see below) |
| `research/**`, `README.md`, `AGENTS.md`, `docs/`, `scripts/` and the rest | No | Not in the image |

**When the image starts using a new file, add that file to `paths` in the same pull request.** For example, if the Dockerfile copies research files so that the site can publish them, add `research/**`, or only the folder that is published. If a script generates pages from them during the build, add the script too.

GitHub checks only the first 3,000 changed files against `paths`, so keep site changes out of a push larger than that.

### Kubernetes manifests

Deploying only changes the running image (`kubectl set image`). A change in `k8s/` takes effect when you apply it yourself, with `kubectl apply -f k8s/<file>`. `k8s/deployment.yml` names the image without a tag, so applying it also switches the site to `:latest`, the last image built.

## Protecting `main`

A one-time setup for a single maintainer, in the repository's **Settings**:

1. Under **Rules → Rulesets**, choose **New ruleset → New branch ruleset**. Set the enforcement status to **Active**, leave the bypass list empty, and add the default branch as the target.
2. Turn on these rules:
   - **Restrict deletions**
   - **Block force pushes**
   - **Require a pull request before merging**, with **0** required approvals, because you can't approve your own pull request. Allow only the squash merge method.
   - **Require status checks to pass**, with `PR check` from GitHub Actions. Leave "Require branches to be up to date before merging" off, unless you want to update every open pull request after each merge.
3. Under **General → Pull Requests**, allow squash merging with **Pull request title and description** as the default message.

From then on GitHub rejects direct pushes to `main`, including yours. If you ever rename the check, update the ruleset too, or every pull request will wait for a check that no longer exists. A pull request first opened against another branch gets its check only after a new push, or after you close and reopen it.
