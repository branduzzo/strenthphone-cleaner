<div align="center">

<img src="https://i.imgur.com/e9CoH5v.jpeg" alt="Branduzzo" height="90" />

# Strenthphone Cleaner

**A local scanner for Strenthphone (aka "strenght Phone") artifacts in Minecraft Java Edition.**

Find copies in your mods, see exactly what matched, and decide whether to remove them. Built by **Branduzzo**.

[![Website](https://img.shields.io/badge/open-branduzzo.it-38BDF8.svg?style=for-the-badge&logo=googlechrome&logoColor=white)](https://branduzzo.it)

</div>

---

## Important security notice

The original Strenthphone mod was created by iVeggie (https://www.tiktok.com/@iveggieofficial) as a fun project and later became part of the Strength SMP streams and lore.

According to the original creator, several people have recently attempted to clone the mod and distribute fake versions. Some of these unofficial copies have reportedly been found to contain RATs (Remote Access Trojans) and other malware designed to steal personal information.

**The original creator has explicitly warned users not to download mods that look like, imitate, or claim to be the phone used by Strength SMP members unless they come from an officially announced source.**

The creator is working towards making the legitimate mod publicly available and plans to announce its release through their official Discord server.

Until an official public release is announced:

- Do not download unofficial Strenthphone clones.
- Do not trust JAR files simply because they use the Strenthphone name or imitate its appearance.
- Scan suspicious archives before installing them.
- Prefer official announcements and download links from the original creator.

**Why this cleaner exists:** This project helps Minecraft Java Edition players identify known "Strenthphone" artifacts and suspicious copies in their local installations. It is intended as a defensive tool to help users protect their systems and personal information.

Stay safe, and only download the original mod from an officially verified source.

## What it checks

The scanner finds Minecraft Java instances from launcher profiles and recognizable game directories. It can discover an instance without knowing its launcher's name. Use `--search` for portable instances stored outside the usual locations.

| Where | What the scanner checks |
|---|---|
| Minecraft `mods`, backups such as `mods-old`, and supported addon or remap folders | The Fabric mod ID and Strenthphone entry-point class inside JARs, including renamed and disabled copies |
| Minecraft configuration and instance data | The exact Strenthphone configuration, identity and data paths |
| An archive you select with `--file` | One JAR or ZIP, useful for checking a copy in Downloads |

A matching Fabric ID and entry point are enough to identify an archive. The scanner can also recognize known samples by SHA-256. A lone indicator or the name of a nested Strenthphone JAR is marked **REVIEW** and kept in place. The archive check reads metadata and the entry index without starting Minecraft or running code from a JAR.



## Run it

On Windows x64, open `Strenthphone-Cleaner-Minecraft-x64.exe`. On Linux x64, open a terminal in this directory and run the following commands.

```bash
chmod +x Strenthphone-Cleaner-linux-x64
./Strenthphone-Cleaner-linux-x64
```

You can also run the [JavaScript source](./cleaner.cjs) with Node.js 24 or newer.

```bash
node cleaner.cjs
```

Press any key to start. The terminal prints the eligible locations, archives, matches and warnings as it goes. If you choose **y**, the scanner deletes the items marked **MATCH** and checks that those paths are gone. Use **n** or run with `--report-only` to leave all files in place. Close the game and your launcher before deleting files. When the report is ready, press any key to exit.

## Choose where it looks

```powershell
.\Strenthphone-Cleaner-Minecraft-x64.exe --report-only
.\Strenthphone-Cleaner-Minecraft-x64.exe --no-defaults --root "D:\Minecraft\My Instance"
.\Strenthphone-Cleaner-Minecraft-x64.exe --no-defaults --search "D:\Portable Games"
.\Strenthphone-Cleaner-Minecraft-x64.exe --no-defaults --file "$HOME\Downloads\example.jar" --report-only
```

| Option | What it does |
|---|---|
| `--root PATH` | Checks the mod locations inside a known Minecraft or launcher folder |
| `--search PATH` | Looks for recognizable Minecraft layouts below a folder or on another drive |
| `--file PATH` | Checks one explicitly selected mod archive |
| `--no-defaults` | Limits the run to the paths you specified |
| `--report-only` | Reports matches without offering to delete them |

Use an option more than once to add multiple locations.

## Reading the result

A result with zero confirmed matches describes the locations and indicators checked. It cannot establish whether a RAT is present elsewhere. A `WARNING` means a path or archive could not be fully checked. A customized launcher may need an explicit path through `--search` or `--root`.

If Strenthphone previously ran, review your Microsoft account activity. For unfamiliar sign-ins, use the account recovery options, change your password, and sign out everywhere. [Recent activity](https://support.microsoft.com/en-us/accounts-billing/security/what-is-the-recent-activity-page) · [Sign out everywhere](https://support.microsoft.com/en-us/accounts-billing/manage/how-to-sign-out-of-your-microsoft-account-everywhere)

## Project structure

| File | Responsibility |
|---|---|
| [`cleaner.cjs`](./cleaner.cjs) | Starts the CLI and coordinates scanning, confirmation and cleanup |
| [`src/minecraft-layout.cjs`](./src/minecraft-layout.cjs) | Discovers launchers and Minecraft instances |
| [`src/minecraft-scanner.cjs`](./src/minecraft-scanner.cjs) | Checks mod locations and sends findings to the report |
| [`src/mod-archive.cjs`](./src/mod-archive.cjs) | Reads archive metadata and checks file indicators |
| [`src/cleanup.cjs`](./src/cleanup.cjs) | Revalidates, deletes and verifies confirmed items |
| [`src/scan-report.cjs`](./src/scan-report.cjs), [`src/terminal.cjs`](./src/terminal.cjs) | Record findings and handle terminal output and input |

## Build it

The source uses Node.js built-ins. From this directory, use Node.js **26.9 or later** to bundle the entry point and its modules into a standalone executable on the target platform. [Node.js single executable applications](https://nodejs.org/api/single-executable-applications.html#virtual-file-system-vfs-for-assets)

```powershell
node --build-sea sea-config.json
```

```bash
node --build-sea sea-linux-config.json
```

## Credits

Build by **Branduzzo** (with the help of my bf ChatGPT 6.3 Astra).

[![Discord](https://img.shields.io/badge/join-branduzzo.it%2Fdiscord-5865F2.svg?style=for-the-badge&logo=discord&logoColor=white)](https://branduzzo.it/discord)
