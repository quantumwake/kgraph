/** Starter diagrams for the Diagram Studio. Plain Mermaid — paste any of them into mermaid.live. */
export const SAMPLES: Record<string, string> = {
    'Release pipeline': `flowchart LR
    commit([Push to main]) --> ci
    subgraph ci [Continuous integration]
        direction LR
        lint[Lint] --> test[Unit tests] --> build[[Build artefacts]]
    end
    build --> gate{All green?}
    gate -- no --> fix[/Fix and re-push/]
    fix -.-> commit
    gate -- yes --> registry[(Registry)]
    subgraph cd [Delivery]
        staging[Deploy staging] --> smoke{{Smoke tests}} --> prod[Deploy prod]
    end
    registry ==> staging
    prod --> done(((Live)))
    classDef ok fill:#064e3b,stroke:#34d399,color:#d1fae5
    classDef bad fill:#4c0519,stroke:#fb7185,color:#ffe4e6
    class done ok
    class fix bad
`,
    'Sign-in flow': `flowchart TD
    start([User opens app]) --> session{Has session?}
    session -->|yes| home[Home]
    session -->|no| login[/Sign-in form/]
    login --> creds{Valid credentials?}
    creds -->|no| error>Show error] --> login
    creds -->|yes| mfa{MFA enabled?}
    mfa -->|no| home
    mfa -->|yes| code[Enter code] --> verify{Code ok?}
    verify -->|yes| home
    verify -.->|3 failures| locked[Lock account]
    style locked fill:#4c0519,stroke:#fb7185
`,
    'Service architecture': `flowchart TB
    web[Web app] & mobile[Mobile app] --> gw{{API gateway}}
    subgraph services [Services]
        auth[Auth] ~~~ orders[Orders] ~~~ catalog[Catalog]
    end
    gw --> auth & orders & catalog
    orders --o queue[(Events)]
    queue --x billing[Billing worker]
    orders --> db[(Orders DB)]
    catalog --> cache[(Cache)]
    auth <--> idp(Identity provider)
    classDef store fill:#0c4a6e,stroke:#38bdf8,color:#e0f2fe
    class db,cache,queue store
`,
    'Empty': `flowchart TD
`,
};
