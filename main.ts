import { App, Plugin, PluginSettingTab, Setting, Notice, MarkdownRenderer, TFile, Component, normalizePath, DataAdapter } from 'obsidian';
const { shell } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');

interface EmailPluginSettings {
	defaultFrom: string;
	includeFrontmatter: boolean;
}

interface FileSystemAdapter extends DataAdapter {
	basePath: string;
}

const DEFAULT_SETTINGS: EmailPluginSettings = {
	defaultFrom: '',
	includeFrontmatter: false
}

export default class EmailPlugin extends Plugin {
	settings: EmailPluginSettings;

	async onload() {
		await this.loadSettings();

		// Add ribbon icon (sidebar button)
		this.addRibbonIcon('mail', 'Export note to email', async (evt: MouseEvent) => {
			await this.exportToEmail();
		});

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
			const serializer = new XMLSerializer();
			const styledHtml = this.wrapWithStyles(serializer.serializeToString(htmlElement));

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
		const vaultPath = (vault.adapter as FileSystemAdapter).basePath;

		for (const img of Array.from(images)) {
			let src = img.getAttribute('src');
			if (!src || src.startsWith('data:')) continue;

			try {
				let imageFile: TFile | null = null;

				// Handle app:// protocol URLs (Obsidian's internal format)
				if (src.startsWith('app://')) {
					// Extract: app://vault-id/C:/path/to/vault/Daily%20Notes/attachments/file.png?timestamp
					// Remove query string and decode
					const urlWithoutQuery = src.split('?')[0];
					const match = urlWithoutQuery.match(/app:\/\/[^\/]+\/(.+)/);

					if (match) {
						let fullPath = decodeURIComponent(match[1]);

						// Convert absolute path to vault-relative path
						// fullPath is like: C:/Users/.../Vault/Daily Notes/attachments/file.png
						// vaultPath is like: C:\Users\...\Vault
						const normalizedVaultPath = vaultPath.replace(/\\/g, '/');
						const normalizedFullPath = fullPath.replace(/\\/g, '/');

						if (normalizedFullPath.startsWith(normalizedVaultPath)) {
							// Remove vault base path to get relative path
							let relativePath = normalizedFullPath.substring(normalizedVaultPath.length);
							if (relativePath.startsWith('/')) relativePath = relativePath.substring(1);

							const abstractFile = vault.getAbstractFileByPath(relativePath);
							if (abstractFile instanceof TFile) {
								imageFile = abstractFile;
							}
						}
					}
				}
				// Handle relative paths
				else if (!src.startsWith('http')) {
					const sourceFolder = sourcePath.substring(0, sourcePath.lastIndexOf('/'));
					const imagePath = normalizePath(path.join(sourceFolder, src));
					const abstractFile = vault.getAbstractFileByPath(imagePath);
					if (abstractFile instanceof TFile) {
						imageFile = abstractFile;
					}
				}
				// Skip external URLs
				else {
					continue;
				}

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
		// Build EML file manually (RFC 822 format)
		const boundary = `----=_Part_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
		const from = this.settings.defaultFrom || '';

		const emlContent = [
			`X-Unsent: 1`,
			`From: ${from}`,
			`To: `,
			`Subject: ${subject}`,
			`MIME-Version: 1.0`,
			`Content-Type: multipart/alternative; boundary="${boundary}"`,
			``,
			`This is a multi-part message in MIME format.`,
			``,
			`--${boundary}`,
			`Content-Type: text/plain; charset="utf-8"`,
			`Content-Transfer-Encoding: 7bit`,
			``,
			`Please view this email in an HTML-capable email client.`,
			``,
			`--${boundary}`,
			`Content-Type: text/html; charset="utf-8"`,
			`Content-Transfer-Encoding: quoted-printable`,
			``,
			this.encodeQuotedPrintable(htmlContent),
			``,
			`--${boundary}--`
		].join('\r\n');

		const sanitizedSubject = subject.replace(/[^a-zA-Z0-9-_]/g, '_');
		const tempPath = path.join(os.tmpdir(), `${sanitizedSubject}.eml`);
		fs.writeFileSync(tempPath, emlContent, 'utf8');
		return tempPath;
	}

	private encodeQuotedPrintable(text: string): string {
		// Simple quoted-printable encoding
		// For simplicity, we'll just use the content as-is since most modern email clients handle it
		// A full implementation would encode characters > 127 and = signs
		return text
			.replace(/=/g, '=3D')
			.replace(/\r\n/g, '\n')
			.split('\n')
			.map(line => {
				// Split long lines (max 76 chars per line in quoted-printable)
				if (line.length <= 76) return line;
				const chunks = [];
				for (let i = 0; i < line.length; i += 75) {
					chunks.push(line.substring(i, i + 75) + '=');
				}
				return chunks.join('\r\n');
			})
			.join('\r\n');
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
