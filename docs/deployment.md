# Checks and deployment

Every pull request runs `scripts/check.sh` as `PR check`. Run it yourself before pushing. It doesn't build the Docker image.

Once the site is up, the script runs its parts side by side, as many at a time as there are processors. That takes about 20 seconds on a recent Mac and a minute on GitHub. Each part prints its output whole when it ends. A failed part is named after its output and again at the end, and all the others still run. The last lines name the three slowest parts.

- Add a new check as a part of its own: a function, a PHP script or a JavaScript check, started with `run` or `js_part` in the list at the end of the script. Keep the slowest first. A part mustn't depend on another part or change files that another part reads.
- `CHECK_JOBS=1 scripts/check.sh` runs the parts one after another. Use it to find out whether a failure comes from parts running side by side.

A push or merge to `main` deploys the site if it changes a file listed under `paths` in `.github/workflows/build-and-deploy.yml`. This includes `website/`, `multiplayer/`, the `Dockerfile`, its ignore files, the workflow and JPEGs in the Eureka source directories copied into the image. Other research and docs changes don't deploy.

- When the image starts using new files, such as research that the site publishes, add them to `paths` in the same pull request. `scripts/check.sh` fails if the Dockerfile copies a file that `paths` leaves out.
- Changes in `k8s/` take effect only when you run `kubectl apply -f k8s/<file>`. `deployment.yml` has no image tag, so applying it also switches the site to `:latest`, the last image built.

## The multiplayer service

[multiplayer/server.php](../multiplayer/server.php) lets visitors of `/eureka/` [see each other ride and crash](eureka.md#other-visitors). It runs as a deployment of its own, from the same image as the site. The town works without it, so you can put it up or take it down at any time.

To put it up, wait until `Build and Deploy` has finished for a commit that contains `multiplayer/`, because the service starts from the last image built. GitHub Actions can update what is in the cluster but not create anything, so run this yourself, once:

```sh
kubectl apply -f k8s/multiplayer.yml
kubectl rollout status deployment/isaakstory-multiplayer
curl -sS -o /dev/null -w '%{http_code}\n' https://isaakstory.org/eureka/live
```

The last command should print `400`, because the service turns away anything but a WebSocket. `404` comes from the site, so the request doesn’t reach the service, and `503` means that the service isn’t running. Then open the same year on two devices and drive.

From then on, every deployment of the site updates the service too. Riders then lose sight of each other, usually for less than half a minute, and ride on. To take it down, run `kubectl delete -f k8s/multiplayer.yml`.

- Keep `replicas: 1`. The rides exist only in the memory of one process.
- Applying the file again switches the service to `:latest`, as with `deployment.yml`.
- The service itself logs nothing. The ingress controller logs each connection like any other request.
