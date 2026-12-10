# AutoLink CI/CD

A PHP 8 and MySQL car rental app, built, deployed and tested by Jenkins on AWS EC2.

| Path | Purpose |
|---|---|
| `app/` | Web application (PHP API, HTML, CSS, JS) |
| `database/` | Database image: schema and seed data |
| `selenium-tests/` | Selenium test image and test cases |
| `Dockerfile` | Web application image |
| `Jenkinsfile` | Pipeline: lint, build, deploy, test, email |
| `infra/setup-ec2.sh` | One-time Jenkins and Docker setup on Ubuntu 24.04 |

After a run, the app is at `http://<server>:8081`.
Demo logins: `customer@autolink.com` and `dealer@autolink.com`, both with the password `password`.

Every push to `main` triggers the pipeline through a GitHub webhook.
