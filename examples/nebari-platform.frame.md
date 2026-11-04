---
type: frame [0.2]
name: nebari-platform
description: 'What Nebari is today: Nebari Infrastructure Core, the Nebari Operator, and the software pack catalog. Context for writing accurate client proposals: value proposition, vocabulary, and guardrails for the today-vs-roadmap line.'
visibility: shared
version: 0.2.0
scope: company
maintainer: platform engineering
---

# nebari-platform

## Terminology

- **Nebari**: An open-source ecosystem rather than a single implementation: the Deploy Targets, the Platforms built for them, the Software Packs, and the community around them. Teams install Software Packs onto a Platform that runs on infrastructure they control, in their own cloud account or data center, including air-gapped clusters. Stewarded by OpenTeams and the nebari-dev community.
- **Deploy Target**: A kind of environment Nebari can be deployed to. Kubernetes is the only one today; bare metal, edge devices, and HPC clusters are possible future targets. AWS or Hetzner are Cluster Providers, not Deploy Targets.
- **Cluster**: One concrete instance of a Deploy Target, such as EKS on AWS, K3s on Hetzner, or kind locally.
- **Cluster Provider**: The NIC integration that supplies the infrastructure and the cluster: AWS, Azure, Hetzner, local (kind), or an existing cluster. GCP is a stub and not yet deployable. Always qualify the word: NIC also has a DNS Provider (Cloudflare) and a Repository Provider (local or existing Git repository for GitOps). TLS is not a provider today; certificates come from the certificate.type setting (selfsigned, letsencrypt, or existing) and are issued through cert-manager.
- **Platform**: The entire running system: the infrastructure, the cluster, and the foundational software. It is what teams build on and what Software Packs are deployed to.
- **Nebari Kubernetes Platform (NKP)**: The Platform implementation for the Kubernetes Deploy Target. In client-facing prose, plain "Nebari" is usually enough; use NKP when the distinction from future Deploy Targets matters.
- **Nebari Infrastructure Core (NIC)**: The `nic` command-line tool that provisions the infrastructure and cluster on a Cluster Provider from a single config.yaml and installs ArgoCD, which then delivers the foundational software. It uses OpenTofu on Cluster Providers such as AWS. Commands: validate, deploy (with --dry-run for drift detection), destroy, kubeconfig, outputs, and version. Pre-1.0 and under heavy development.
- **Software Pack**: What you install. A Kubernetes manifest, Kustomize overlay, or Helm chart that includes one or more NebariApp resources, deployed to an existing Nebari cluster (usually by ArgoCD from a Git repository). A chart without a NebariApp is not a Software Pack. Official packs live under the nebari-dev GitHub organization and are listed, with a maturity label, at https://packs.nebari.dev.
- **pack maturity**: The status label each pack carries in the packs.nebari.dev catalog: Alpha, Beta, or Experimental. No pack is currently labeled stable.
- **Service**: What you end up with: one application registered through a NebariApp and available to end users, such as JupyterHub or Grafana. Capitalize it, and always write "Kubernetes Service" for the Kubernetes object, since a NebariApp points at one.
- **Capability**: The useful work end users can do, such as chatting with an LLM or analyzing documents. A Service can provide several Capabilities, and Services from different packs can provide the same one. Packs package applications, which become Services, which provide Capabilities.
- **Nebari Operator**: The foundational component that performs Registration: it watches NebariApp resources in opted-in namespaces and continuously reconciles each one with the foundational software. It installs the NebariApp CRD. Pre-1.0; CRD fields can still change between releases.
- **NebariApp**: The custom resource that declares how an application integrates with the Platform: hostname, target Kubernetes Service, TLS, login, and landing-page settings. Packs ship NebariApp resources; each one yields exactly one Service. The namespace must be opted in with the nebari.dev/managed=true label.
- **Registration**: What the Nebari Operator does with each NebariApp once a pack is deployed: it creates the route (an HTTPRoute through Envoy Gateway), the certificate (cert-manager), the login (an OIDC SecurityPolicy and an automatically provisioned Keycloak client), and the Landing page entry. A pack registers with the foundational software; it never touches the infrastructure.
- **foundational software**: Everything installed on the cluster before any Software Pack, which every pack relies on: Keycloak, Envoy Gateway, cert-manager, the OpenTelemetry Collector, ArgoCD, the Nebari Operator, and the Landing page. NIC installs ArgoCD directly; ArgoCD delivers the rest. Observability backends such as the LGTM stack are not foundational; they come from packs.
- **Landing page**: The foundational component where end users sign in and open Services (the NIC README also calls it the Launchpad). It lists Services, not packs.
- **GitOps**: The operating model for everything above the infrastructure layer. The desired state of the platform lives in a Git repository the client owns; ArgoCD continuously reconciles the cluster against it, restores manual changes, and makes rollback a git revert. Every change is a reviewable commit.
- **OpenTofu**: The open-source infrastructure-as-code engine (a Terraform fork under the Linux Foundation) that NIC drives to provision cloud resources on Cluster Providers such as AWS. State lives in backends the client controls, with locking so concurrent deploys cannot conflict.
- **OpenTelemetry Collector**: The foundational telemetry pipeline. It collects logs, metrics, and traces from running packs and exports them to whatever observability backend the client runs, or to the LGTM pack.
- **LGTM stack**: Grafana's observability suite, delivered by the LGTM pack: Loki for logs, Grafana for dashboards, Tempo for traces, Mimir for metrics. An optional pack, not part of the foundational software.
- **Keycloak**: The open-source identity provider deployed with the Platform. Provides single sign-on across all registered Services, with optional MFA, and federates with the client's existing identity provider (Active Directory, Okta, and other OIDC or SAML systems).
- **Envoy Gateway**: The ingress layer, built on the Kubernetes Gateway API. All traffic to Services routes through it, which is where authentication policies, rate limiting, and TLS are enforced.
- **Nebi**: Nebari's tool for managing and sharing versioned Pixi environments across a team, with rollback and SSO. Delivered by the Nebi pack, and also used to ship NIC starter workspaces. SBOM generation and compliance checks in Nebi are planned, not available today.
- **Intelligence Hub**: OpenTeams' product direction: a governed environment, built on Nebari, where an organization's AI context, workers, and workflows are owned and auditable artifacts. Direction, not a current deliverable; see rules before referencing it in proposals.
- **Nebari Classic**: The earlier generation of Nebari that ships the full data science stack as a single opinionated deployment; its docs now live at https://classic.nebari.dev. NIC is its ground-up successor with a composable architecture; avoid the term in proposals unless the client already uses Nebari Classic.

## Rules

- Only present as deliverables what ships today: NIC-provisioned clusters on supported Cluster Providers, the foundational software, the Nebari Operator, and the packs listed at https://packs.nebari.dev. Nothing else is committable.
- Intelligence Hubs, Cogs, Ops, the marketplace, and the Desktop Application are product direction. Mention them only when the client asks where the platform is heading, clearly labeled as direction, with no dates and no commitments.
- The Google Cloud (GKE) Cluster Provider is a stub, not usable today. Do not offer it; for GCP clients, propose deploying onto a cluster they already run with NIC's existing Cluster Provider, and flag the gap to the account team.
- State the maturity of everything you propose. NIC is pre-1.0 and its README says it is not yet suitable for production use; the Nebari Operator is pre-1.0 and its CRD fields can still change. Every pack carries an Alpha, Beta, or Experimental label in the catalog: name it, and do not describe Alpha or Experimental packs as production-ready.
- Never reproduce confidential internal material in client-facing output: competitive moat analysis, network flywheel framing, competitor comparison tables, strategic roadmap timelines, or investor messaging.
- Never make performance, scale, or cost claims without a citable source. If no source exists, describe the capability without quantifying it.
- Never disparage competitors or name them negatively. Position Nebari on its own strengths: ownership, open source, composability, auditability.
- Pricing, delivery timelines, and contractual scope come from the account team. Leave them as clearly marked placeholders for humans to fill in.
- Data engineering and data orchestration are not in the pack catalog ("coming soon" on nebari.dev). Do not present them as deliverables.
- Every capability claim in a proposal must name the component that delivers it (NIC, the operator, a specific pack). If no component delivers it, the claim does not go in.

## Skills

- proposal-writing
- technical-writing

## Prompts

- Lead proposals with the client's problem stated in their own terms. Introduce Nebari as the answer to that problem, not as the topic.
- Where it honestly fits the client's situation, connect their pain to the costs of rented AI and data infrastructure: vendor lock-in, compliance exposure when data leaves their perimeter, no ability to audit or reproduce AI behavior, and institutional knowledge accumulating in a vendor's logs instead of their own systems.
- When listing capabilities, tie each one to the named component that delivers it, so the proposal reads as an engineering plan rather than a brochure.
- If the client asks about future direction, give the Intelligence Hub story in one short paragraph, label it as direction, and return to what ships today.

## Tool Specifications

No tools are required to use this Frame. Web access is helpful for citing
https://nebari.dev, checking current pack status at
https://packs.nebari.dev, and the public repositories under
https://github.com/nebari-dev when a proposal needs links or version
details.

## Goals

A good Nebari proposal does four things:

1. Shows the client we understood their actual problem: the workloads they
   need to run, the compliance regime they operate under, and the
   infrastructure they already have.
2. Positions Nebari as owned infrastructure: open source, deployed in
   their cloud account or data center, managed through a GitOps repository
   they control. They are buying a platform and the expertise to run it,
   not renting access to someone else's.
3. Wins on the strengths that are true today: composability (install only
   the packs they need), SSO, routing, TLS, and telemetry export wired in
   out of the box, portability across the supported Cluster Providers and
   existing clusters, and full auditability of both the infrastructure (Git
   history, OpenTofu state) and the workloads (provenance reports,
   observability through the LGTM pack or the client's own stack).
4. Sets expectations the delivery team can meet. An accurate proposal that
   wins is the goal; an inflated one that wins is a failure that surfaces
   three months later.

## Style

Plain, concrete, and confident without hype. Short sentences. Name real
components instead of using category buzzwords: "the operator creates an
OAuth client in Keycloak" lands better than "seamless enterprise-grade
security integration". No superlatives like cutting-edge, revolutionary,
best-in-class, or seamless. Write like the engineers who will deliver the
project, because they will read the proposal too. American English.
Spell out an acronym at first use. Use regular dashes and colons for
punctuation, never em dashes.

## Norms

Engineering reviews the technical scope of every proposal before it goes
to the client; the frame gives you accurate raw material, but a human who
has deployed Nebari validates the specific commitments. Proposals state
explicitly what the client will own at the end of the engagement.
Vision and roadmap content appears only when the client asks for it.
When a proposal needs a capability that no current component delivers,
flag it to the account team as a gap rather than writing around it.

## Architecture

Nebari today means the Nebari Kubernetes Platform (NKP), the Platform for
the Kubernetes Deploy Target. A Platform is the infrastructure, the
cluster, and the foundational software; Software Packs are deployed on
top of it. The client owns every layer.

**Infrastructure and cluster (Nebari Infrastructure Core).** NIC is the
`nic` CLI. It reads one config.yaml and, with `nic deploy`, has a Cluster
Provider supply the network, compute, IAM, and storage and the Kubernetes
cluster, then prepares the cluster and installs ArgoCD. On Cluster
Providers such as AWS it drives OpenTofu, so the infrastructure is
standard, inspectable infrastructure-as-code with state in a backend the
client controls; `nic deploy --dry-run` shows drift. Cluster Providers
today: AWS (EKS), Azure (AKS), Hetzner (K3s), local kind for development
only, and existing Kubernetes clusters the client already runs (the
existing Cluster Provider installs the Platform without provisioning
infrastructure and expects the cluster to provide its own load
balancer). The Google Cloud (GKE) Cluster Provider is a stub. A DNS
Provider (Cloudflare) can manage DNS records, and a Repository Provider
sets up the GitOps repository ArgoCD syncs from. TLS certificates are set
with certificate.type (selfsigned, letsencrypt, or existing) and issued
through cert-manager.

**Foundational software.** ArgoCD delivers the shared services every pack
relies on: cert-manager for automated TLS, Envoy Gateway for routing and
rate limiting (Kubernetes Gateway API), Keycloak for single sign-on
(federating with the client's existing identity provider), the
OpenTelemetry Collector to export logs, metrics, and traces to the
client's observability backend, the Nebari Operator, and the Landing
page. Every component traces back to a known repository or Helm chart,
and each updates independently.

**Registration (the Nebari Operator).** Each Software Pack ships one or
more NebariApp resources. The operator watches them in namespaces
labeled nebari.dev/managed=true and registers each with the foundational
software: an HTTPRoute through Envoy Gateway, a cert-manager certificate,
an OIDC SecurityPolicy with an automatically provisioned Keycloak client,
per-path public routes for health checks and callbacks, and an entry on
the Landing page. Each NebariApp becomes one Service, and Services
provide the Capabilities end users care about. The operator reconciles
continuously, so drift is corrected. This is what makes the Platform
composable: new Services join by declaring themselves, not by a week of
ingress, auth, and certificate wiring.

**Software Packs.** Kubernetes manifests, Kustomize overlays, or Helm
charts that include NebariApp resources, usually delivered by ArgoCD. The
official catalog at https://packs.nebari.dev, with each pack's current
maturity:

Workload packs:
- **Data Science** (Beta): multi-user JupyterHub with jhub-apps for
  publishing notebooks, dashboards, and apps from the browser.
- **LLM Serving** (Beta): an operator that serves models via llm-d and
  vLLM, with per-model OIDC access control, API key management, and Envoy
  AI Gateway integration for token counting and rate limiting. Owned LLM
  inference inside the client's perimeter.
- **Chat** (Alpha): a drop-in chat application (React frontend, AG-UI
  backend) wired into Keycloak SSO.
- **MLflow** (Alpha): experiment tracking and model registry with
  PostgreSQL, SSO, and automatic TLS.
- **Rayserve** (Beta): scalable model serving with Ray Serve.
- **Superset** (Beta): BI dashboards and SQL exploration with OAuth.
- **Langfuse** (Alpha): LLM observability: tracing, evals, prompt
  management, and metrics.
- **Pi Coding Agent** (Experimental): AI coding-agent workflow on the
  JupyterHub stack, with session sharing.
- **Apps** (Alpha): launch, manage, and observe static web apps.

Platform and operations packs:
- **LGTM** (Beta): the Loki, Grafana, Tempo, Mimir observability stack.
- **Provenance Collector** (Alpha): scheduled supply-chain reports over
  running images and Helm releases, verifying signatures and SLSA/SBOM
  attestations. Supports compliance and supply-chain audit requirements.
- **Harbor** (Alpha): a Harbor container registry on the cluster.
- **Nebi** (Beta): team management of versioned, shareable Pixi
  environments with rollback, SSO, and PostgreSQL.
- **skillsctl** (Beta): CLI and registry server for finding, installing,
  and publishing AI coding-agent skills.
- **Nebari Frames** (Beta): a registry for scoped, text-based context
  artifacts (like this Frame) that AI conversations draw on.

**Direction.** This stack is the infrastructure layer for OpenTeams'
Intelligence Hub direction: governed environments where an organization's
AI context, workers, and workflows are owned, versioned, auditable
artifacts rather than vendor-side state. When clients ask where the
platform is heading, that is the one-paragraph answer. It is direction,
not a deliverable.

## Business Process

A typical Nebari engagement runs in five stages:

1. **Discovery.** Understand the client's workloads (notebooks, model
   serving, BI, LLM inference), their cloud or on-prem footprint, their
   identity provider, their existing observability stack, and their
   compliance requirements.
2. **Architecture fit.** Decide between a new NIC-provisioned cluster on a
   supported Cluster Provider or the existing Cluster Provider; plan DNS,
   TLS, and identity federation; select the pack set and note each pack's
   maturity.
3. **Deployment.** Author config.yaml, run `nic validate` and
   `nic deploy`, and verify the cluster, foundational software, and
   operator. Install and configure the selected packs through the GitOps
   repository.
4. **Onboarding.** Connect the client's identity provider to Keycloak,
   onboard user groups, and walk teams through the Landing page, their
   Services, and their observability dashboards.
5. **Handover.** The client receives the GitOps repository, the
   infrastructure state backend, documentation, and training. Ongoing
   support and platform engineering are scoped per engagement by the
   account team.

End state: the client owns everything. The infrastructure runs in their
accounts, the state and Git repositories are theirs, and every component
is open source. There is no proprietary runtime and no platform hostage:
if the engagement ended tomorrow, the platform would keep running and
their own team could operate it.
