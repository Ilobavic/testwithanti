import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileText, Search, Trash2, Upload } from 'lucide-react';
import { api, getStoredToken, getStoredWorkspaceId } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Avatar } from '../components/ui/Avatar';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { formatBytes, formatDate } from '../utils/format';

export function FilesPage() {
  const { user, hasRole, activeWorkspaceId } = useAuth();
  const { toast } = useToast();
  const fileInputRef = useRef(null);

  const [files, setFiles] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [uploadProjectId, setUploadProjectId] = useState('GENERAL');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const isManager = hasRole('MANAGER');

  const fetchFiles = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, projectId: projectFilter });
      const [fileRes, projRes] = await Promise.all([
        api.get(`/files?${qs.toString()}`),
        api.get('/projects?limit=50'),
      ]);
      setFiles(fileRes.files || []);
      setProjects(projRes.projects || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, projectFilter, toast]);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles, activeWorkspaceId]);

  const handleUpload = async (fileObj) => {
    if (!fileObj) return;
    if (fileObj.size > 10 * 1024 * 1024) {
      toast.error('File exceeds 10 MB size limit');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', fileObj);
      if (uploadProjectId && uploadProjectId !== 'GENERAL') {
        formData.append('projectId', uploadProjectId);
      }

      await api.post('/files/upload', formData);
      toast.success(`Uploaded "${fileObj.name}"`);
      fetchFiles();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownload = async (fileRecord) => {
    try {
      const res = await fetch(`/api/files/${fileRecord.id}/download`, {
        headers: {
          Authorization: `Bearer ${getStoredToken()}`,
          'X-Workspace-Id': getStoredWorkspaceId(),
        },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Download failed');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileRecord.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/files/${deleteTarget.id}`);
      toast.success('File deleted');
      setDeleteTarget(null);
      fetchFiles();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Files</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Securely upload, organize by project, and share documents across your workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Target project for upload"
            value={uploadProjectId}
            onChange={(e) => setUploadProjectId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="GENERAL">General Workspace</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => handleUpload(e.target.files?.[0])}
          />
          <Button onClick={() => fileInputRef.current?.click()} loading={uploading}>
            <Upload className="h-4 w-4" />
            Upload File
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search uploaded files..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <select
            aria-label="Filter files by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ALL">All projects</option>
            <option value="GENERAL">General Workspace</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : files.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No files uploaded yet"
          description="Upload specs, design assets, PDFs, or spreadsheets (up to 10 MB)."
          action={
            <Button onClick={() => fileInputRef.current?.click()} loading={uploading}>
              <Upload className="h-4 w-4" />
              Upload first file
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">File Name</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Uploaded By</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {files.map((f) => {
                  const canRemove = isManager || f.uploaderId === user?.id;
                  return (
                    <tr key={f.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                        <div className="flex items-center gap-2.5">
                          <FileText className="h-4 w-4 shrink-0 text-indigo-500" />
                          <span className="truncate max-w-xs">{f.originalName}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {f.project ? f.project.name : 'General Workspace'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Avatar name={f.uploader?.name} src={f.uploader?.avatarUrl} size="xs" />
                          <span className="text-xs">{f.uploader?.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{formatBytes(f.size)}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{formatDate(f.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDownload(f)}
                            aria-label={`Download ${f.originalName}`}
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                          {canRemove && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                              onClick={() => setDeleteTarget(f)}
                              aria-label={`Delete ${f.originalName}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete file"
        description={`Permanently delete "${deleteTarget?.originalName}" from storage?`}
        confirmLabel="Delete file"
      />
    </div>
  );
}
