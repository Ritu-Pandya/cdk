import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
// import * as sqs from 'aws-cdk-lib/aws-sqs';

export class CdkStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // S3 bucket for static site hosting
    const siteBucket = new cdk.aws_s3.Bucket(this, 'SiteBucket', {
      websiteIndexDocument: 'index.html',
      publicReadAccess: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // CodeBuild project to build React app
    const project = new cdk.aws_codebuild.PipelineProject(this, 'ReactBuildProject', {
      buildSpec: cdk.aws_codebuild.BuildSpec.fromObject({
        version: '0.2',
        phases: {
          install: {
            commands: [
              'npm install',
            ],
          },
          build: {
            commands: [
              'npm run build',
            ],
          },
        },
        artifacts: {
          'base-directory': 'dist',
          files: [ '**/*' ],
        },
      }),
      environment: {
        buildImage: cdk.aws_codebuild.LinuxBuildImage.STANDARD_7_0,
        environmentVariables: {
          BUCKET_NAME: { value: siteBucket.bucketName },
        },
      },
    });

    // Grant build project access to S3 bucket
    siteBucket.grantReadWrite(project);

    // Source artifact and build artifact
    const sourceOutput = new cdk.aws_codepipeline.Artifact();
    const buildOutput = new cdk.aws_codepipeline.Artifact();

    // CodePipeline
    new cdk.aws_codepipeline.Pipeline(this, 'ReactAppPipeline', {
      pipelineName: 'ReactAppPipeline',
      stages: [
        {
          stageName: 'Source',
          actions: [
            new cdk.aws_codepipeline_actions.GitHubSourceAction({
              actionName: 'GitHub_Source',
              owner: '<YOUR_GITHUB_USERNAME>',
              repo: '<YOUR_REPO_NAME>',
              oauthToken: cdk.SecretValue.ssmSecure('github-token-parameter'),
              output: sourceOutput,
              branch: 'main',
            }),
          ],
        },
        {
          stageName: 'Build',
          actions: [
            new cdk.aws_codepipeline_actions.CodeBuildAction({
              actionName: 'React_Build',
              project,
              input: sourceOutput,
              outputs: [buildOutput],
            }),
          ],
        },
        {
          stageName: 'Deploy',
          actions: [
            new cdk.aws_codepipeline_actions.S3DeployAction({
              actionName: 'S3_Deploy',
              bucket: siteBucket,
              input: buildOutput,
              extract: true,
            }),
          ],
        },
      ],
    });
  }
}
