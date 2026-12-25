# Bookmarkly documentation

Start with [project-documentation.md](project-documentation.md) for the system overview, repository map, API routes, local workflow, testing, CI/CD, and Azure architecture.

| Document                                                          | Purpose                                                                    |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [Project documentation](project-documentation.md)                 | End-to-end project guide and documentation index.                          |
| [Azure infrastructure proposal](azure-infrastructure-proposal.md) | Target Azure design, identity model, networking, cost, and open decisions. |
| [Production cutover](production-cutover.md)                       | Deploy, smoke-check, rollback, and legacy-repository archival procedure.   |
| [UI mockups](mockups/README.md)                                   | Current mobile screens plus the admin console concept.                     |
| [Nx migration baseline](nx-migration-baseline.md)                 | Phase 0 baseline and CI timing comparison.                                 |
| [Phone uniqueness migration](phone-uniqueness-migration.md)       | Audit, clean up duplicate phones, and verify atomic sign-up.               |
| [Infrastructure provisioning](../infra/azure/README.md)           | Bicep and Azure CLI provisioning options.                                  |
| [Infrastructure graphic](diagrams/azure-infrastructure.svg)       | Standalone SVG of the Azure production baseline.                           |
