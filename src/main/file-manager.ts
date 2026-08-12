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
}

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
    '.css', '.scss', '.less', '.html', '.htm', '.xml', '.svg',
    '.py', '.rb', '.go', '.rs', '.java', '.kt', '.swift',
    '.c', '.cpp', '.h', '.hpp', '.cs', '.php',
    '.sh', '.bash', '.zsh', '.fish', '.ps1',
    '.yml', '.yaml', '.toml', '.ini', '.cfg', '.conf',
    '.env', '.gitignore', '.dockerignore',
    '.vue', '.svelte', '.astro',
    '.graphql', '.gql', '.prisma',
    '.sql', '.r', '.m', '.mm',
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

      // Limit file size to 1MB for reading
      if (stat.size > 1024 * 1024) {
        return {
          path: filePath,
          content: `[File too large: ${(stat.size / 1024).toFixed(1)} KB]`,
          extension,
        };
      }

      // Check if it's a text file
      if (this.isTextFile(extension)) {
        const content = fs.readFileSync(filePath, 'utf-8');
        return { path: filePath, content, extension };
      }

      return {
        path: filePath,
        content: `[Binary file: ${extension || 'no extension'}]`,
        extension,
      };
    } catch (error) {
      console.error('Failed to read file:', error);
      return null;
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

  async stat(filePath: string): Promise<{ size: number; modifiedAt: string; isDirectory: boolean } | null> {
    try {
      const s = fs.statSync(filePath);
      return {
        size: s.size,
        modifiedAt: s.mtime.toISOString(),
        isDirectory: s.isDirectory(),
      };
    } catch {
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
