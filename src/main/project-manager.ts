import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

export interface Project {
  id: string;
  name: string;
  description: string;
  directory: string;
  createdAt: string;
  updatedAt: string;
}

export class ProjectManager {
  private projectsPath: string;
  private projects: Project[] = [];

  constructor(userDataPath: string) {
    this.projectsPath = path.join(userDataPath, 'projects.json');
    this.loadProjects();
  }

  private loadProjects(): void {
    try {
      if (fs.existsSync(this.projectsPath)) {
        const data = fs.readFileSync(this.projectsPath, 'utf-8');
        this.projects = JSON.parse(data);
      }
    } catch (error) {
      console.error('Failed to load projects:', error);
      this.projects = [];
    }
  }

  private saveProjects(): void {
    try {
      const dir = path.dirname(this.projectsPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.projectsPath, JSON.stringify(this.projects, null, 2), 'utf-8');
    } catch (error) {
      console.error('Failed to save projects:', error);
    }
  }

  listProjects(): Project[] {
    return [...this.projects].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  createProject(name: string, description: string, directory: string): Project {
    const now = new Date().toISOString();
    const project: Project = {
      id: uuidv4(),
      name,
      description,
      directory,
      createdAt: now,
      updatedAt: now,
    };
    this.projects.push(project);
    this.saveProjects();
    return project;
  }

  deleteProject(projectId: string): boolean {
    const index = this.projects.findIndex((p) => p.id === projectId);
    if (index === -1) return false;
    this.projects.splice(index, 1);
    this.saveProjects();
    return true;
  }

  updateProject(projectId: string, updates: Record<string, string>): Project | null {
    const project = this.projects.find((p) => p.id === projectId);
    if (!project) return null;

    if (updates.name !== undefined) project.name = updates.name;
    if (updates.description !== undefined) project.description = updates.description;
    if (updates.directory !== undefined) project.directory = updates.directory;
    project.updatedAt = new Date().toISOString();

    this.saveProjects();
    return project;
  }

  getProject(projectId: string): Project | null {
    return this.projects.find((p) => p.id === projectId) || null;
  }
}
