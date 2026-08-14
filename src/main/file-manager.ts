import * as fs from 'fs';
import * as path from 'path';

export interface FileEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
  extension: string;
  size?: number;
  modifiedAt?: string;
  children?: FileEntry[];
}

export interface FileContent {
  path: string;
  content: string;
  extension: string;
  encoding?: string;
  lineCount?: number;
  size?: number;
  createdAt?: string;
  modifiedAt?: string;
  isBinary?: boolean;
}

export interface ImageFileData {
  path: string;
  name: string;
  extension: string;
  mime: string;
  dataUrl: string;
  size: number;
  createdAt: string;
  modifiedAt: string;
}

const IMAGE_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.tiff': 'image/tiff',
  '.tif': 'image/tiff',
};

export const IMAGE_EXTENSIONS = new Set(Object.keys(IMAGE_MIME));

export class FileManager {
  // Directories to exclude from listing
  private excludeDirs = new Set([
    'node_modules', '.git', '.svn', '.hg',
    '__pycache__', '.venv', 'venv', '.env',
    'dist', 'build', '.next', '.nuxt',
    '.cache', 'coverage', '.idea', '.vscode',
  ]);

  // File extensions that are text-readable
  private textExtensions = new Set([
    '.txt', '.md', '.json', '.js', '.jsx', '.ts', '.tsx',
    '.css', '.scss', '.less', '.html', '.htm', '.xml',
    '.py', '.rb', '.go', '.rs', '.java', '.kt', '.swift',
    '.c', '.cpp', '.h', '.hpp', '.cs', '.php',
    '.sh', '.bash', '.zsh', '.fish', '.ps1', '.psm1', '.psd1',
    '.yml', '.yaml', '.toml', '.ini', '.cfg', '.conf',
    '.env', '.gitignore', '.dockerignore',
    '.vue', '.svelte', '.astro',
    '.graphql', '.gql', '.prisma',
    '.sql', '.r', '.m', '.mm',
    // Data / logs / scripts
    '.csv', '.tsv', '.log', '.jsonl', '.ndjson',
    '.bat', '.cmd', '.bas', '.cls', '.vbs', '.inc', '.def',
    '.properties', '.reg', '.htaccess', '.lock',
    // Diff / patch
    '.diff', '.patch',
    // Build / config
    '.dockerfile', '.makefile', '.mk', '.cmake', '.gradle',
    '.csproj', '.sln', '.vcxproj', '.editorconfig',
    '.eslintrc', '.prettierrc', '.babelrc',
    // Template / markup
    '.hbs', '.ejs', '.pug', '.jade', '.coffee',
    '.wxml', '.wxss', '.wxs', '.njk',
    // Scripting / other languages
    '.lua', '.pl', '.pm', '.tcl', '.awk', '.groovy',
    '.scala', '.clj', '.ex', '.exs', '.erl', '.hrl',
    '.hs', '.ml', '.tex', '.bib', '.rst', '.adoc', '.org',
    '.asm', '.s', '.v', '.vhdl', '.ahk', '.r',
  ]);

  async listDirectory(dirPath: string): Promise<FileEntry[]> {
    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      const result: FileEntry[] = [];

      for (const entry of entries) {
        if (this.excludeDirs.has(entry.name)) continue;
        if (entry.name.startsWith('.')) continue;

        const fullPath = path.join(dirPath, entry.name);
        const extension = path.extname(entry.name).toLowerCase();

        try {
          const stat = fs.statSync(fullPath);
          const fileEntry: FileEntry = {
            name: entry.name,
            path: fullPath,
            type: entry.isDirectory() ? 'directory' : 'file',
            extension,
            size: stat.size,
            modifiedAt: stat.mtime.toISOString(),
          };

          result.push(fileEntry);
        } catch {
          // Skip files we can't stat
        }
      }

      // Sort: directories first, then alphabetically
      result.sort((a, b) => {
        if (a.type !== b.type) {
          return a.type === 'directory' ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });

      return result;
    } catch (error) {
      console.error('Failed to list directory:', error);
      return [];
    }
  }

  async readFile(filePath: string): Promise<FileContent | null> {
    try {
      const extension = path.extname(filePath).toLowerCase();
      const stat = fs.statSync(filePath);
      const size = stat.size;

      // Limit file size to 1MB for reading
      if (size > 1024 * 1024) {
        return {
          path: filePath,
          content: `[File too large: ${(size / 1024).toFixed(1)} KB]`,
          extension,
          size,
          createdAt: stat.birthtime.toISOString(),
          modifiedAt: stat.mtime.toISOString(),
          isBinary: false,
        };
      }

      const buf = fs.readFileSync(filePath);

      // Text? (extension whitelist OR content has no NUL bytes)
      if (this.looksLikeText(extension, buf)) {
        const { encoding, text } = this.decodeText(buf);
        return {
          path: filePath,
          content: text,
          extension,
          encoding,
          lineCount: text.split('\n').length,
          size,
          createdAt: stat.birthtime.toISOString(),
          modifiedAt: stat.mtime.toISOString(),
          isBinary: false,
        };
      }

      return {
        path: filePath,
        content: `[Binary file: ${extension || 'no extension'}]`,
        extension,
        size,
        createdAt: stat.birthtime.toISOString(),
        modifiedAt: stat.mtime.toISOString(),
        isBinary: true,
      };
    } catch (error) {
      console.error('Failed to read file:', error);
      return null;
    }
  }

  /** True when the extension is known-text OR the head of the buffer has no NUL bytes */
  private looksLikeText(extension: string, buf: Buffer): boolean {
    if (this.textExtensions.has(extension)) return true;
    const head = buf.subarray(0, Math.min(buf.length, 8192));
    return !head.includes(0);
  }

  /** Detect encoding (UTF-8 / UTF-8 BOM / GBK / other) and decode to a JS string */
  private decodeText(buf: Buffer): { encoding: string; text: string } {
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      return { encoding: 'UTF-8 (BOM)', text: buf.subarray(3).toString('utf8') };
    }
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(buf);
      return { encoding: 'UTF-8', text: buf.toString('utf8') };
    } catch {
      try {
        const text = new TextDecoder('gbk').decode(buf);
        return { encoding: 'GBK', text };
      } catch {
        return { encoding: '其他', text: buf.toString('latin1') };
      }
    }
  }

  async writeFile(filePath: string, content: string): Promise<boolean> {
    try {
      fs.writeFileSync(filePath, content, 'utf-8');
      return true;
    } catch (error) {
      console.error('Failed to write file:', error);
      return false;
    }
  }

  async exists(filePath: string): Promise<boolean> {
    return fs.existsSync(filePath);
  }

  async stat(filePath: string): Promise<{ size: number; modifiedAt: string; createdAt: string; isDirectory: boolean; extension: string } | null> {
    try {
      const s = fs.statSync(filePath);
      return {
        size: s.size,
        modifiedAt: s.mtime.toISOString(),
        createdAt: s.birthtime.toISOString(),
        isDirectory: s.isDirectory(),
        extension: path.extname(filePath).toLowerCase(),
      };
    } catch {
      return null;
    }
  }

  /**
   * Copy selected files into a per-upload temporary directory inside the
   * project (hidden dot-dir, so it won't clutter the file tree). Returns the
   * new names + paths so they can be passed to Claude as @-mentions.
   */
  async uploadFiles(projectDir: string, sourcePaths: string[]): Promise<{ name: string; path: string }[]> {
    const results: { name: string; path: string }[] = [];
    if (!projectDir || sourcePaths.length === 0) return results;
    try {
      const sessionDir = path.join(projectDir, '.claude-gui-uploads', `upload-${Date.now()}`);
      fs.mkdirSync(sessionDir, { recursive: true });
      for (const src of sourcePaths) {
        const name = path.basename(src);
        const ext = path.extname(name);
        const base = path.basename(name, ext);
        let dest = path.join(sessionDir, name);
        let i = 1;
        while (fs.existsSync(dest)) {
          dest = path.join(sessionDir, `${base}_${i++}${ext}`);
        }
        try {
          fs.copyFileSync(src, dest);
          results.push({ name: path.basename(dest), path: dest });
        } catch (err) {
          console.error('Failed to copy upload:', err);
        }
      }
    } catch (err) {
      console.error('Failed to create upload dir:', err);
    }
    return results;
  }

  /** Read an image file into a data URL plus metadata */
  async readImage(filePath: string): Promise<ImageFileData | null> {
    try {
      const extension = path.extname(filePath).toLowerCase();
      const mime = IMAGE_MIME[extension] || 'application/octet-stream';
      const buf = fs.readFileSync(filePath);
      const stat = fs.statSync(filePath);
      return {
        path: filePath,
        name: path.basename(filePath),
        extension,
        mime,
        dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
        size: stat.size,
        createdAt: stat.birthtime.toISOString(),
        modifiedAt: stat.mtime.toISOString(),
      };
    } catch (error) {
      console.error('Failed to read image:', error);
      return null;
    }
  }

  async createDirectory(dirPath: string): Promise<boolean> {
    try {
      fs.mkdirSync(dirPath, { recursive: true });
      return true;
    } catch (error) {
      console.error('Failed to create directory:', error);
      return false;
    }
  }

  /** Recursive file search for @-mention autocomplete */
  async searchFiles(rootDir: string, query: string, maxResults: number = 20): Promise<string[]> {
    const results: string[] = [];
    const lowerQuery = query.toLowerCase();

    const walk = (dir: string, depth: number) => {
      if (depth > 5 || results.length >= maxResults) return;
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (results.length >= maxResults) break;
          if (entry.name.startsWith('.') || this.excludeDirs.has(entry.name)) continue;
          const fullPath = path.join(dir, entry.name);
          const relPath = path.relative(rootDir, fullPath);
          if (entry.isDirectory()) {
            if (relPath.toLowerCase().includes(lowerQuery)) {
              results.push(relPath + '/');
            }
            walk(fullPath, depth + 1);
          } else {
            if (relPath.toLowerCase().includes(lowerQuery)) {
              results.push(relPath);
            }
          }
        }
      } catch { /* skip inaccessible */ }
    };

    walk(rootDir, 0);
    return results.slice(0, maxResults);
  }

  async deleteItem(itemPath: string): Promise<boolean> {
    try {
      const stat = fs.statSync(itemPath);
      if (stat.isDirectory()) {
        fs.rmSync(itemPath, { recursive: true, force: true });
      } else {
        fs.unlinkSync(itemPath);
      }
      return true;
    } catch (error) {
      console.error('Failed to delete item:', error);
      return false;
    }
  }

  private isTextFile(extension: string): boolean {
    return this.textExtensions.has(extension);
  }
}
