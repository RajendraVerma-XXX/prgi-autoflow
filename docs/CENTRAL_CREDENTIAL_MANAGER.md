# PRGI Central Credential Manager

All account passwords are stored in Windows Credential Manager through `keytar`. Credential records are scoped by environment (`uat` or `mou`) and normalized account email. Signup metadata JSON/Excel files contain account metadata only and must never be used as password stores.

## Enroll credentials

Set an existing account password (hidden terminal input):

```powershell
npm run credentials:set -- --email=owner@example.com --mobile=9876543210 --identity=ownerApplicant --env=uat
```

Set the password template used when creating a new Owner/Applicant account (hidden terminal input):

```powershell
npm run credentials:signup-template -- --identity=ownerApplicant --env=uat
```

The Signup workflow retrieves this template from Windows Credential Manager, uses it for account creation, then stores the resulting account password under the generated email. No default password is embedded in Signup test data.

Set an invited Publisher password only after activation and against the latest Part-A handoff:

```powershell
npm run credentials:publisher -- --env=uat
```

## Identity values

- `ownerApplicant` — Owner/Applicant account
- `invitedPublisher` — Publisher invited by Part-A
- `printerKeeper` — Printer/Keeper account
- `iprUser` — IPR account
- `admin` — Admin account
- `legacy` — Compatibility identity for older enrolled accounts

## Environment isolation

UAT and MOU are separate credential namespaces. Always pass `--env=uat` or `--env=mou` to the enrollment command. A credential saved in one environment is not automatically available in the other.

## Migrated login flows

Signup, Publisher Profile, Registration Part-A/Part-B, Printer/Keeper, New Edition Owner login, New Edition Owner eSign, Revise Registration, Regularity, Scanner, Ceasing, Help Desk, Help Desk Grievance and Ownership Transfer retrieve passwords through the central credential manager. New Edition and Revise Registration read only the account email and timestamps from Signup metadata, then retrieve the password from Windows Credential Manager.

## Important

- Do not put passwords in `.env`, JSON, Excel, source files, logs or handoff files.
- `OWNER_LOGIN_ID` may select an account, but its password must already be enrolled for the selected environment.
- `PRGI_USERNAME` selects the account for legacy module workflows; enroll that email using `credentials:set`.
- The password template is a secure Credential Manager entry, not a project file.
- On a new Windows machine, install project dependencies and enroll credentials again; Windows Credential Manager entries do not travel with the ZIP.


## Strict identity enforcement

Every credential retrieval must provide the expected identity. Owner/Applicant workflows use `ownerApplicant`; invited Publisher workflows use `invitedPublisher`; Printer/Keeper workflows use `printerKeeper`; IPR workflows use `iprUser`. Generic administrative workflows default to `admin`, and can override the role with `PRGI_CREDENTIAL_IDENTITY` set to a supported identity.

Re-enroll existing accounts after upgrading. The manager intentionally refuses untyped legacy entries instead of silently assigning them to a role or environment.

## Update credentials

Re-enroll an account with `npm run credentials:set -- --email=... --mobile=... --identity=... --env=uat` to rotate its password. The command replaces the credential only within the selected email and environment namespace.


## Credential health and revocation

Verify an enrolled credential without displaying its password:

```powershell
npm run credentials:check -- --email=owner@example.com --identity=ownerApplicant --env=uat
```

Remove a credential only after explicitly confirming the operation:

```powershell
npm run credentials:remove -- --email=owner@example.com --identity=ownerApplicant --env=uat --confirm=REMOVE
```

Removal is scoped to the selected email, identity and environment. The manager refuses deletion if the stored record does not match all three.
