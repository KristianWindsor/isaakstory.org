# Checks and deployment

Every pull request runs `scripts/check.sh` as `PR check`. Run it yourself before pushing. It doesn't build the Docker image.

A push or merge to `main` deploys the site if it changes a file listed under `paths` in `.github/workflows/build-and-deploy.yml`. This includes `website/`, the `Dockerfile`, its ignore files, the workflow and JPEGs in the two Eureka source directories copied into the image. Other research and docs changes don't deploy.

- When the image starts using new files, such as research that the site publishes, add them to `paths` in the same pull request.
- Changes in `k8s/` take effect only when you run `kubectl apply -f k8s/<file>`. `deployment.yml` has no image tag, so applying it also switches the site to `:latest`, the last image built.
