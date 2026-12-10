// AutoLink CI/CD pipeline.
// Plugins: Git, GitHub, Pipeline, Docker Pipeline, JUnit, Warnings NG, Email Extension.
pipeline {
    agent any

    triggers {
        githubPush()
    }

    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
        timestamps()
        timeout(time: 40, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '15'))
    }

    environment {
        NETWORK  = 'autolink-net'
        DB       = 'autolink-db'
        WEB      = 'autolink-web'
        APP_PORT = '8081'
    }

    stages {
        stage('Code Linting') {
            steps {
                deleteDir()
                checkout scm
                sh 'mkdir -p reports/lint'
                script {
                    docker.image('composer:2').inside('--entrypoint= -e COMPOSER_HOME=/tmp/composer') {
                        sh '''
                            composer install --no-interaction --no-progress
                            find app -name '*.php' -print0 | xargs -0 -n1 php -l
                            vendor/bin/phpcs --report-full --report-checkstyle=reports/lint/phpcs.xml
                        '''
                    }
                    docker.image('node:22-alpine').inside('-e npm_config_cache=/tmp/npm') {
                        sh '''
                            npm ci --no-audit --no-fund
                            npx eslint app scripts -f checkstyle -o reports/lint/eslint.xml || { npm run lint:js; exit 1; }
                        '''
                    }
                }
            }
            post {
                always {
                    recordIssues(
                        enabledForFailure: true,
                        tools: [
                            phpCodeSniffer(pattern: 'reports/lint/phpcs.xml'),
                            esLint(pattern: 'reports/lint/eslint.xml')
                        ]
                    )
                }
            }
        }

        stage('Code Build') {
            steps {
                script {
                    docker.image('composer:2').inside('--entrypoint= -e COMPOSER_HOME=/tmp/composer') {
                        sh '''
                            composer validate --strict
                            composer install --no-dev --no-interaction --no-progress
                        '''
                    }
                    docker.image('node:22-alpine').inside('-e npm_config_cache=/tmp/npm') {
                        sh '''
                            npm ci --no-audit --no-fund
                            npm run build
                            test -s dist/index.html && test -s dist/app.js && test -s dist/style.css
                        '''
                    }
                }
            }
        }

        stage('Containerized Deployment') {
            steps {
                script {
                    docker.build("autolink-db:${env.BUILD_NUMBER}", 'database')
                    docker.build("autolink-web:${env.BUILD_NUMBER}", '.')
                }
                // Every run starts from a fresh, seeded database, so its password
                // is generated per run instead of being stored anywhere in Git.
                sh '''#!/bin/bash
                    set -euo pipefail
                    docker network inspect "$NETWORK" >/dev/null 2>&1 || docker network create "$NETWORK"
                    docker rm -fv "$WEB" "$DB" >/dev/null 2>&1 || true

                    export DB_PASS=$(openssl rand -hex 16)
                    export MYSQL_PASSWORD=$DB_PASS
                    export MYSQL_ROOT_PASSWORD=$(openssl rand -hex 16)

                    docker run -d --name "$DB" --network "$NETWORK" --restart unless-stopped \
                        -e MYSQL_DATABASE=autolink -e MYSQL_USER=autolink \
                        -e MYSQL_PASSWORD -e MYSQL_ROOT_PASSWORD \
                        "autolink-db:$BUILD_NUMBER" \
                        --innodb-buffer-pool-size=64M --performance-schema=OFF

                    docker run -d --name "$WEB" --network "$NETWORK" --restart unless-stopped \
                        -e DB_HOST="$DB" -e DB_NAME=autolink -e DB_USER=autolink -e DB_PASS \
                        -p "$APP_PORT:80" "autolink-web:$BUILD_NUMBER"

                    # The cars API only succeeds when the web container can query the database.
                    for attempt in $(seq 1 60); do
                        if curl -fsS "http://localhost:$APP_PORT/api/cars.php" 2>/dev/null | grep -q '"success":true'; then
                            echo "Application and database are up on port $APP_PORT"
                            curl -fsS -o /dev/null -w 'Home page: HTTP %{http_code}\\n' "http://localhost:$APP_PORT/"
                            docker ps --filter "network=$NETWORK"
                            exit 0
                        fi
                        sleep 3
                    done
                    echo 'Application did not become ready'
                    docker logs --tail 50 "$DB"
                    docker logs --tail 50 "$WEB"
                    exit 1
                '''
            }
        }

        stage('Containerized Selenium Testing') {
            steps {
                script {
                    docker.build("autolink-selenium:${env.BUILD_NUMBER}", 'selenium-tests')
                }
                sh '''
                    docker run --rm --network "$NETWORK" --shm-size=1g \
                        -u "$(id -u):$(id -g)" -e HOME=/tmp \
                        -e BASE_URL="http://$WEB" \
                        -v "$WORKSPACE/reports:/reports" \
                        "autolink-selenium:$BUILD_NUMBER"
                '''
            }
        }
    }

    post {
        always {
            // If the pipeline failed before Selenium ran, say so in a report,
            // so that every email still carries report.xml.
            sh '''
                mkdir -p reports
                if [ ! -s reports/report.xml ]; then
                    cat > reports/report.xml <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<testsuites><testsuite name="selenium" tests="1" failures="0" errors="0" skipped="1"><testcase classname="pipeline" name="selenium_tests"><skipped message="The pipeline stopped before the Selenium stage."/></testcase></testsuite></testsuites>
XML
                fi
            '''
            junit testResults: 'reports/report.xml', allowEmptyResults: true
            archiveArtifacts artifacts: 'reports/**', allowEmptyArchive: true
            // Recipient: Manage Jenkins > System > Extended E-mail Notification.
            emailext(
                to: '$DEFAULT_RECIPIENTS',
                subject: "${currentBuild.currentResult}: ${env.JOB_NAME} #${env.BUILD_NUMBER}",
                mimeType: 'text/html',
                body: """<h3>AutoLink CI/CD pipeline</h3>
<p><b>Build number:</b> ${env.BUILD_NUMBER}<br>
<b>Status:</b> ${currentBuild.currentResult == 'SUCCESS' ? 'Success' : 'Failure'}<br>
<b>Build URL:</b> <a href="${env.BUILD_URL}">${env.BUILD_URL}</a></p>
<p>The Selenium test report (report.xml) is attached.</p>""",
                attachmentsPattern: 'reports/report.xml'
            )
            // Keep the small EC2 disk from filling up with old images.
            sh '''
                for image in autolink-web autolink-db autolink-selenium; do
                    docker images "$image" --format '{{.Repository}}:{{.Tag}}' | grep -v ":$BUILD_NUMBER$" | xargs -r docker rmi >/dev/null 2>&1 || true
                done
                docker image prune -f >/dev/null || true
            '''
        }
    }
}
