# ArcherOps

ArcherOps is a WXT browser extension for concurrent course scraping from ArchersHub.

## Table of Contents

- [About the Project](#about-the-project)
- [Getting Started](#getting-started)
- [Usage](#usage)
- [License](#license)
- [Acknowledgments](#acknowledgments)

## About the Project

ArcherOps extracts course details for a selected academic session using your signed-in ArchersHub browser session. It runs requests concurrently, reports progress and errors, and saves extraction results and logs in the extension.

### Built With

- [WXT](https://wxt.dev/)
- [React](https://react.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/)

## Getting Started

### Prerequisites

- Bun
- Node.js 22.12 or later
- Chrome or Firefox
- An ArchersHub account

### Installation

From the ArcherOps repository root, install dependencies and build the Chrome extension.

```sh
bun install --frozen-lockfile
bun run build
```

In Chrome, open `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**. Select `.output/chrome-mv3`.

For Firefox, run `bun run build:firefox`. Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select `manifest.json` in `.output/firefox-mv2`.

## Usage

1. Sign in to ArchersHub in the browser where ArcherOps is installed.
2. Open ArcherOps and select an academic session in **Extraction**. Use **Refresh lists** to update the sessions and course list.
3. Enter the course codes, one per line, and set **Concurrent requests** from 1 to 12.
4. Choose **Extract Courses**. You can close the popup while the background job runs. Reopen it to check progress or stop the run.
5. Open **Logs** for activity and errors. Open **Results** to review saved runs and download their JSON or logs.

## License

Distributed under the MIT License. See [LICENSE](LICENSE).

## Acknowledgments

README structure adapted from [Best-README-Template](https://github.com/othneildrew/Best-README-Template).
