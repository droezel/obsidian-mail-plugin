# Research: Creating an Obsidian Plugin for Note-to-Email Conversion

## Overview

This document provides comprehensive research on how to create an Obsidian plugin that converts the current note to HTML email and opens the default email client on Windows.

## Approach Overview

The best approach involves:
1. Converting Markdown to HTML using Obsidian's `MarkdownRenderer` API
2. Creating an EML file with HTML body and `X-Unsent: 1` header
3. Opening the EML file with the system's default email client

## Key Components

### 1. Plugin Setup

- Use the [Obsidian Sample Plugin](https://github.com/obsidianmd/obsidian-sample-plugin) as a template
- Requires Node.js v16+
- Written in TypeScript, compiled to JavaScript
- Install in `<vault>/.obsidian/plugins/<plugin-name>/`

**Basic Setup:**
```bash
# Clone sample plugin
git clone https://github.com/obsidianmd/obsidian-sample-plugin.git

# Install dependencies
npm install

# Build
npm run dev
```

### 2. Getting Active Note Content

```typescript
const activeFile = this.app.workspace.getActiveFile();
if (!activeFile) return;

const content = await this.app.vault.read(activeFile);
```

### 3. Converting Markdown to HTML

Use Obsidian's `MarkdownRenderer.render()` method (based on the [obsidian-copy-as-html](https://github.com/mvdkwast/obsidian-copy-as-html) plugin):

```typescript
private async renderMarkdown(markdown: string, path: string): Promise<HTMLElement> {
  const wrapper = document.createElement('div');
  await MarkdownRenderer.render(
    this.app,
    markdown,
    wrapper,
    path,
    this.view
  );

  return wrapper;
}

// Extract HTML
const htmlElement = await this.renderMarkdown(content, activeFile.path);
const htmlString = htmlElement.innerHTML;
```

### 4. Creating EML File with HTML Body

Install `eml-format` package:
```bash
npm install eml-format
```

Create EML with HTML content and `X-Unsent: 1` header:
```typescript
const emlformat = require('eml-format');
const fs = require('fs');
const os = require('os');
const path = require('path');

const emailData = {
  from: "",  // Empty or user's email
  to: "",    // Empty - user fills in email client
  subject: activeFile.basename,  // Use note title
  html: htmlString,
  headers: {
    'X-Unsent': '1'  // Critical: marks as draft
  }
};

const eml = await new Promise((resolve, reject) => {
  emlformat.build(emailData, (error, eml) => {
    if (error) reject(error);
    else resolve(eml);
  });
});

// Save to temp file
const tempPath = path.join(os.tmpdir(), `${activeFile.basename}.eml`);
fs.writeFileSync(tempPath, eml);
```

### 5. Opening Default Email Client

Use Electron's `shell` module (available in Obsidian):
```typescript
const { shell } = require('electron');

// Open EML file with default handler
await shell.openPath(tempPath);
```

## Important Considerations

### Limitations of mailto: Protocol

- ❌ **mailto: does NOT support HTML** - only plain text
- ❌ Limited body length (varies by client)
- ✅ **EML file approach DOES support HTML**

### X-Unsent Header

- Works with Outlook (tested on Microsoft 365 v16, Windows 10)
- Opens EML as draft/compose window, not read-only
- Thunderbird ignores this header (opens as read-only)
- Use UNIX-style "LF-only" newlines instead of Windows-style CR-LF for best results

### Image Handling

The `obsidian-copy-as-html` plugin converts images to data URIs, which embeds them directly in HTML. This is crucial for EML files since they won't have access to vault files:

```typescript
// Convert images to data URIs
const images = htmlElement.querySelectorAll('img');
for (const img of images) {
  const src = img.getAttribute('src');
  // Read image file and convert to base64 data URI
  // img.src = `data:image/png;base64,${base64Data}`;
}
```

### Plugin Structure

```
obsidian-note-to-email/
├── main.ts              # Main plugin code
├── manifest.json        # Plugin metadata
├── package.json         # Dependencies
├── tsconfig.json        # TypeScript config
├── styles.css           # Optional styles
└── README.md
```

## Alternative Approaches

### Option 1: Copy HTML to Clipboard

Instead of opening email client, copy HTML to clipboard for pasting into webmail:
```typescript
const data = new ClipboardItem({
  "text/html": new Blob([htmlString], { type: "text/html" }),
});
await navigator.clipboard.write([data]);
```

### Option 2: Outlook Automation (Windows-only)

For Outlook-specific automation with more control, but requires:
- Windows only
- COM automation or Microsoft Graph API
- More complex setup

## Recommended Implementation Steps

1. **Start with Sample Plugin**: Clone the [obsidian-sample-plugin](https://github.com/obsidianmd/obsidian-sample-plugin)
2. **Add Command**: Register a command "Export to Email"
3. **Implement Core Logic**:
   - Get active file content
   - Convert to HTML using MarkdownRenderer
   - Handle images (convert to data URIs)
   - Create EML file with eml-format
   - Open with shell.openPath()
4. **Add Settings** (optional):
   - Default "From" email address
   - Include/exclude frontmatter
   - Styling options

## Example Plugin Command

```typescript
this.addCommand({
  id: 'export-to-email',
  name: 'Export note to email',
  callback: async () => {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) {
      new Notice('No active file');
      return;
    }

    try {
      // 1. Get content
      const content = await this.app.vault.read(activeFile);

      // 2. Convert to HTML
      const htmlElement = await this.renderMarkdown(content, activeFile.path);

      // 3. Process images
      await this.embedImages(htmlElement);

      // 4. Create EML
      const emlPath = await this.createEML(
        activeFile.basename,
        htmlElement.innerHTML
      );

      // 5. Open in email client
      await shell.openPath(emlPath);

      new Notice('Email draft opened');
    } catch (error) {
      new Notice(`Error: ${error.message}`);
    }
  }
});
```

## Full Implementation Example

```typescript
import { App, Plugin, PluginSettingTab, Setting, Notice, MarkdownRenderer } from 'obsidian';
const { shell } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const emlformat = require('eml-format');

interface EmailPluginSettings {
  defaultFrom: string;
  includeFrontmatter: boolean;
}

const DEFAULT_SETTINGS: EmailPluginSettings = {
  defaultFrom: '',
  includeFrontmatter: false
}

export default class EmailPlugin extends Plugin {
  settings: EmailPluginSettings;

  async onload() {
    await this.loadSettings();

    this.addCommand({
      id: 'export-to-email',
      name: 'Export note to email',
      callback: async () => {
        await this.exportToEmail();
      }
    });

    this.addSettingTab(new EmailSettingTab(this.app, this));
  }

  async exportToEmail() {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) {
      new Notice('No active file');
      return;
    }

    try {
      new Notice('Preparing email...');

      // Get content
      let content = await this.app.vault.read(activeFile);

      // Remove frontmatter if needed
      if (!this.settings.includeFrontmatter) {
        content = this.removeFrontmatter(content);
      }

      // Convert to HTML
      const htmlElement = await this.renderMarkdown(content, activeFile.path);

      // Process images
      await this.embedImages(htmlElement, activeFile.path);

      // Create styled HTML
      const styledHtml = this.wrapWithStyles(htmlElement.innerHTML);

      // Create EML
      const emlPath = await this.createEML(
        activeFile.basename,
        styledHtml
      );

      // Open in email client
      await shell.openPath(emlPath);

      new Notice('Email draft opened');
    } catch (error) {
      new Notice(`Error: ${error.message}`);
      console.error('Email export error:', error);
    }
  }

  private async renderMarkdown(markdown: string, sourcePath: string): Promise<HTMLElement> {
    const wrapper = document.createElement('div');
    const component = new Component();

    await MarkdownRenderer.render(
      this.app,
      markdown,
      wrapper,
      sourcePath,
      component
    );

    return wrapper;
  }

  private async embedImages(htmlElement: HTMLElement, sourcePath: string): Promise<void> {
    const images = htmlElement.querySelectorAll('img');
    const vault = this.app.vault;
    const sourceFolder = sourcePath.substring(0, sourcePath.lastIndexOf('/'));

    for (const img of Array.from(images)) {
      const src = img.getAttribute('src');
      if (!src || src.startsWith('data:') || src.startsWith('http')) continue;

      try {
        // Resolve relative path
        const imagePath = path.join(sourceFolder, src).replace(/\\/g, '/');
        const imageFile = vault.getAbstractFileByPath(imagePath);

        if (imageFile && imageFile instanceof TFile) {
          const arrayBuffer = await vault.readBinary(imageFile);
          const base64 = this.arrayBufferToBase64(arrayBuffer);
          const ext = imageFile.extension.toLowerCase();
          const mimeType = this.getMimeType(ext);

          img.setAttribute('src', `data:${mimeType};base64,${base64}`);
        }
      } catch (error) {
        console.error('Failed to embed image:', src, error);
      }
    }
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  private getMimeType(extension: string): string {
    const mimeTypes: { [key: string]: string } = {
      'png': 'image/png',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'gif': 'image/gif',
      'svg': 'image/svg+xml',
      'webp': 'image/webp'
    };
    return mimeTypes[extension] || 'image/png';
  }

  private wrapWithStyles(html: string): string {
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 800px;
      margin: 0 auto;
      padding: 20px;
    }
    img {
      max-width: 100%;
      height: auto;
    }
    code {
      background-color: #f4f4f4;
      padding: 2px 6px;
      border-radius: 3px;
      font-family: 'Courier New', Courier, monospace;
    }
    pre {
      background-color: #f4f4f4;
      padding: 10px;
      border-radius: 5px;
      overflow-x: auto;
    }
    blockquote {
      border-left: 4px solid #ddd;
      margin: 0;
      padding-left: 16px;
      color: #666;
    }
  </style>
</head>
<body>
  ${html}
</body>
</html>`;
  }

  private removeFrontmatter(content: string): string {
    const frontmatterRegex = /^---\n[\s\S]*?\n---\n/;
    return content.replace(frontmatterRegex, '');
  }

  private async createEML(subject: string, htmlContent: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const emailData = {
        from: this.settings.defaultFrom,
        to: '',
        subject: subject,
        html: htmlContent,
        headers: {
          'X-Unsent': '1'
        }
      };

      emlformat.build(emailData, (error: any, eml: string) => {
        if (error) {
          reject(error);
          return;
        }

        try {
          const tempPath = path.join(os.tmpdir(), `${subject}.eml`);
          fs.writeFileSync(tempPath, eml);
          resolve(tempPath);
        } catch (err) {
          reject(err);
        }
      });
    });
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}

class EmailSettingTab extends PluginSettingTab {
  plugin: EmailPlugin;

  constructor(app: App, plugin: EmailPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl('h2', { text: 'Email Export Settings' });

    new Setting(containerEl)
      .setName('Default From Address')
      .setDesc('Default email address for the From field')
      .addText(text => text
        .setPlaceholder('[email protected]')
        .setValue(this.plugin.settings.defaultFrom)
        .onChange(async (value) => {
          this.plugin.settings.defaultFrom = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Include Frontmatter')
      .setDesc('Include YAML frontmatter in the email')
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.includeFrontmatter)
        .onChange(async (value) => {
          this.plugin.settings.includeFrontmatter = value;
          await this.plugin.saveSettings();
        }));
  }
}
```

## Resources

- [Obsidian Developer Docs](https://docs.obsidian.md/)
- [Obsidian Sample Plugin](https://github.com/obsidianmd/obsidian-sample-plugin)
- [obsidian-copy-as-html Reference](https://github.com/mvdkwast/obsidian-copy-as-html)
- [eml-format Package](https://github.com/papnkukn/eml-format)
- [Obsidian TypeScript API](https://docs.obsidian.md/Reference/TypeScript+API/App)

## Technical Notes

### Obsidian API Specifics

- `this.app` provides access to the Obsidian app instance
- `this.app.workspace.getActiveFile()` gets the currently open note
- `this.app.vault.read()` reads file content
- `MarkdownRenderer.render()` is the modern method (replaces deprecated `renderMarkdown()`)

### EML Format

The EML format follows RFC 822 standard:
- Uses MIME headers
- Supports multipart content
- Can include inline images as base64
- `X-Unsent: 1` is a special header for marking drafts

### Electron Integration

Obsidian runs on Electron, which provides:
- Node.js integration (fs, path, os modules available)
- `shell` module for opening files with default applications
- Full access to Node.js packages via npm

## Known Issues & Limitations

1. **Thunderbird**: Does not respect `X-Unsent: 1` header
2. **Image Size**: Large images increase EML file size significantly
3. **Complex Markdown**: Some Obsidian-specific features may not render perfectly
4. **Dataview/Templater**: Dynamic content won't be expanded
5. **Internal Links**: Need to be converted or removed for email

## Future Enhancements

- [ ] Add support for custom CSS/styling
- [ ] Option to send via SMTP instead of opening email client
- [ ] Support for attaching original markdown file
- [ ] Handle Obsidian internal links
- [ ] Expand Dataview queries before conversion
- [ ] Support for selecting specific sections to export
- [ ] Email template system
- [ ] Batch export multiple notes

## Testing Checklist

- [ ] Basic markdown (headers, lists, bold, italic)
- [ ] Code blocks
- [ ] Images (local and embedded)
- [ ] Tables
- [ ] Blockquotes
- [ ] Task lists
- [ ] Footnotes
- [ ] Internal links
- [ ] External links
- [ ] Frontmatter handling
- [ ] Special characters
- [ ] Large files
- [ ] Files without extension

## Conclusion

This approach provides a clean, cross-client solution that works with any email client that supports EML files with HTML content. The key is using the EML format with `X-Unsent: 1` header rather than trying to use mailto: links, which don't support HTML formatting.
