#!/bin/bash
# One-time setup of the CI/CD server on Ubuntu 24.04 (EC2). Installs Docker and
# Jenkins with the required plugins, and creates the pipeline job.
# Run as root:  sudo bash setup-ec2.sh <git-repository-url>
set -euxo pipefail

REPO_URL="${1:?usage: setup-ec2.sh <git-repository-url>}"
JENKINS_HOME=/var/lib/jenkins
export DEBIAN_FRONTEND=noninteractive

# Swap: Jenkins, MySQL and Chromium together need more than a small instance has.
if [ ! -f /swapfile ]; then
    fallocate -l 4G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

apt-get update
apt-get install -y docker.io git curl openssl fontconfig openjdk-21-jre
systemctl enable --now docker

# Jenkins LTS
curl -fsSL https://pkg.jenkins.io/debian-stable/jenkins.io-2026.key \
    -o /usr/share/keyrings/jenkins-keyring.asc
echo "deb [signed-by=/usr/share/keyrings/jenkins-keyring.asc] https://pkg.jenkins.io/debian-stable binary/" \
    > /etc/apt/sources.list.d/jenkins.list
apt-get update
apt-get install -y jenkins
systemctl stop jenkins
usermod -aG docker jenkins

# Plugins
curl -fsSL -o /tmp/plugin-manager.jar \
    https://github.com/jenkinsci/plugin-installation-manager-tool/releases/download/2.13.2/jenkins-plugin-manager-2.13.2.jar
java -jar /tmp/plugin-manager.jar --war /usr/share/java/jenkins.war \
    --plugin-download-directory "$JENKINS_HOME/plugins" \
    --plugins git github workflow-aggregator pipeline-stage-view docker-workflow \
              junit warnings-ng email-ext timestamper ws-cleanup

# Pipeline job that reads the Jenkinsfile from GitHub
mkdir -p "$JENKINS_HOME/jobs/autolink-pipeline"
cat > "$JENKINS_HOME/jobs/autolink-pipeline/config.xml" <<XML
<?xml version='1.1' encoding='UTF-8'?>
<flow-definition plugin="workflow-job">
  <description>AutoLink CI/CD pipeline</description>
  <keepDependencies>false</keepDependencies>
  <properties>
    <org.jenkinsci.plugins.workflow.job.properties.PipelineTriggersJobProperty>
      <triggers>
        <com.cloudbees.jenkins.GitHubPushTrigger><spec></spec></com.cloudbees.jenkins.GitHubPushTrigger>
      </triggers>
    </org.jenkinsci.plugins.workflow.job.properties.PipelineTriggersJobProperty>
  </properties>
  <definition class="org.jenkinsci.plugins.workflow.cps.CpsScmFlowDefinition" plugin="workflow-cps">
    <scm class="hudson.plugins.git.GitSCM" plugin="git">
      <configVersion>2</configVersion>
      <userRemoteConfigs>
        <hudson.plugins.git.UserRemoteConfig><url>$REPO_URL</url></hudson.plugins.git.UserRemoteConfig>
      </userRemoteConfigs>
      <branches><hudson.plugins.git.BranchSpec><name>*/main</name></hudson.plugins.git.BranchSpec></branches>
    </scm>
    <scriptPath>Jenkinsfile</scriptPath>
    <lightweight>true</lightweight>
  </definition>
  <disabled>false</disabled>
</flow-definition>
XML
chown -R jenkins:jenkins "$JENKINS_HOME"

systemctl enable --now jenkins
echo "Jenkins is starting on port 8080."
echo "Unlock it with: sudo cat $JENKINS_HOME/secrets/initialAdminPassword"
