pipeline {
    agent any

    triggers {
        githubPush()
    }

    environment {
        APP_NAME    = 'shortlink'
        IMAGE_TAG   = 'shortlink:latest'
        HEALTH_URL  = 'http://localhost:3000/api/health'
        CI          = 'true'
    }

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '10'))
    }

    stages {
        stage('STAGE 1: CHECKOUT') {
            steps {
                echo 'Pulling latest source code from GitHub...'
                checkout scm
            }
        }

        stage('STAGE 2: INSTALL DEPENDENCIES') {
            steps {
                echo 'Installing Node.js dependencies...'
                script {
                    if (isUnix()) {
                        sh '''
                            if [ -f package-lock.json ]; then
                                npm ci
                            else
                                npm install
                            fi
                        '''
                    } else {
                        bat '''
                            if exist package-lock.json (
                                npm ci
                            ) else (
                                npm install
                            )
                        '''
                    }
                }
            }
        }

        stage('STAGE 3: TEST') {
            steps {
                echo 'Running automated Jest & Supertest suite...'
                script {
                    if (isUnix()) {
                        sh 'npm run test:ci'
                    } else {
                        bat 'npm run test:ci'
                    }
                }
            }
            post {
                always {
                    junit allowEmptyResults: false, testResults: 'test-results/junit.xml'
                }
            }
        }

        stage('STAGE 4: BUILD') {
            steps {
                echo 'Running application build verification...'
                script {
                    if (isUnix()) {
                        sh 'npm run build'
                    } else {
                        bat 'npm run build'
                    }
                }
            }
        }

        stage('STAGE 5: DOCKER BUILD') {
            steps {
                echo "Building Docker image ${IMAGE_TAG}..."
                script {
                    if (isUnix()) {
                        sh "docker build -t ${IMAGE_TAG} ."
                    } else {
                        bat "docker build -t ${IMAGE_TAG} ."
                    }
                }
            }
        }

        stage('STAGE 6: DEPLOY') {
            steps {
                echo 'Deploying ShortLink stack with Docker Compose...'
                script {
                    if (isUnix()) {
                        sh '''
                            docker compose down --remove-orphans || true
                            docker compose up --build -d
                        '''
                    } else {
                        bat '''
                            docker compose down --remove-orphans
                            docker compose up --build -d
                        '''
                    }
                }
            }
        }

        stage('STAGE 7: VERIFICATION') {
            steps {
                echo 'Verifying running containers and /api/health endpoint...'
                script {
                    if (isUnix()) {
                        sh '''
                            docker compose ps
                            ATTEMPTS=0
                            MAX_ATTEMPTS=12
                            until curl -fsS "${HEALTH_URL}" | grep -q '"status":"ok"'; do
                                ATTEMPTS=$((ATTEMPTS + 1))
                                if [ "${ATTEMPTS}" -ge "${MAX_ATTEMPTS}" ]; then
                                    echo "Health check failed after ${MAX_ATTEMPTS} attempts."
                                    docker compose logs --tail=50 app
                                    exit 1
                                fi
                                echo "Waiting for ShortLink API (${ATTEMPTS}/${MAX_ATTEMPTS})..."
                                sleep 5
                            done
                            echo "ShortLink is healthy!"
                        '''
                    } else {
                        bat '''
                            docker compose ps
                            powershell -NoProfile -Command "$ok=$false; for($i=1; $i -le 12; $i++){ try { $r=Invoke-RestMethod -Uri '%HEALTH_URL%' -TimeoutSec 5; if($r.status -eq 'ok'){ Write-Host 'ShortLink is healthy!'; $ok=$true; break } } catch {}; Write-Host \"Waiting for ShortLink API ($i/12)...\"; Start-Sleep -Seconds 5 }; if(-not $ok){ docker compose logs --tail=50 app; exit 1 }"
                        '''
                    }
                }
            }
        }
    }

    post {
        success {
            echo 'ShortLink CI/CD pipeline completed successfully!'
        }
        failure {
            echo 'Pipeline failed. Deployment aborted or verification failed.'
        }
    }
}
