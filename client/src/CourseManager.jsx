import { useEffect, useState } from 'react';
import { ArrowRight, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { api, messageFrom } from './api.js';
import { useToast } from './context.jsx';
import { EmptyState, InlineError, Price } from './components.jsx';

const blankForm = () => ({ title: '', description: '', videoUrl: '', thumbnailUrl: '', category: '', regularPrice: 0, discountPrice: '', status: 'draft', modules: [] });

export default function CourseManager() {
  const [courses, setCourses] = useState([]);
  const [form, setForm] = useState(blankForm());
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const notify = useToast();
  const load = () => api.get('/admin/courses').then(({ data }) => setCourses(data.courses)).catch((issue) => setError(messageFrom(issue))).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const updateModule = (moduleIndex, key, value) => setForm((current) => ({ ...current, modules: current.modules.map((module, index) => index === moduleIndex ? { ...module, [key]: value } : module) }));
  const updateLesson = (moduleIndex, lessonIndex, key, value) => setForm((current) => ({ ...current, modules: current.modules.map((module, index) => index === moduleIndex ? { ...module, lessons: module.lessons.map((lesson, lessonPosition) => lessonPosition === lessonIndex ? { ...lesson, [key]: value } : lesson) } : module) }));
  const addModule = () => update('modules', [...form.modules, { title: '', lessons: [{ title: '', description: '' }] }]);
  const addLesson = (moduleIndex) => setForm((current) => ({ ...current, modules: current.modules.map((module, index) => index === moduleIndex ? { ...module, lessons: [...module.lessons, { title: '', description: '' }] } : module) }));
  const removeModule = (moduleIndex) => update('modules', form.modules.filter((_, index) => index !== moduleIndex));
  const removeLesson = (moduleIndex, lessonIndex) => setForm((current) => ({ ...current, modules: current.modules.map((module, index) => index === moduleIndex ? { ...module, lessons: module.lessons.filter((_, lessonPosition) => lessonPosition !== lessonIndex) } : module) }));
  const uploadLessonVideo = async (file, moduleIndex, lessonIndex) => {
    const data = new FormData();
    data.append('file', file);
    data.append('kind', 'video');
    setBusy(true); setError('');
    try {
      const response = await api.post('/admin/media', data);
      updateLesson(moduleIndex, lessonIndex, 'video', { publicId: response.data.asset.publicId, type: response.data.asset.type, format: response.data.asset.format });
      notify('Lesson video uploaded.');
    } catch (issue) { setError(messageFrom(issue)); }
    finally { setBusy(false); }
  };
  const startEdit = (course) => {
    setEditing(course);
    setForm({ title: course.title, description: course.description, videoUrl: course.courseVideoUrl || '', thumbnailUrl: course.previewMedia?.url || '', category: course.category?.name || '', regularPrice: course.regularPrice, discountPrice: course.discountPrice ?? '', status: course.status, modules: (course.modules || []).map((module) => ({ ...module, lessons: module.lessons || [] })) });
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const cancelEdit = () => { setEditing(null); setForm(blankForm()); setError(''); };
  const save = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    const payload = {
      ...(editing || {}),
      title: form.title.trim(), description: form.description.trim(), shortDescription: form.description.trim().slice(0, 260), category: form.category.trim(),
      regularPrice: editing ? Number(form.regularPrice) : 0,
      discountPrice: editing && form.discountPrice !== '' ? Number(form.discountPrice) : undefined,
      status: editing ? form.status : 'draft',
      outcomes: editing?.outcomes || [], modules: form.modules.filter((module) => module.title.trim()).map((module) => ({ title: module.title.trim(), lessons: module.lessons.filter((lesson) => lesson.title.trim()).map((lesson) => ({ title: lesson.title.trim(), description: lesson.description || '', ...(lesson.video?.publicId ? { video: lesson.video } : {}) })) })),
      courseVideoUrl: form.videoUrl.trim(),
      thumbnailUrl: form.thumbnailUrl.trim()
    };
    try {
      if (editing) await api.put(`/admin/courses/${editing._id}`, payload);
      else await api.post('/admin/courses', payload);
      notify(editing ? 'Course updated.' : 'Course saved as a draft. Set its price before publishing.');
      cancelEdit(); await load();
    } catch (issue) { setError(messageFrom(issue)); }
    finally { setBusy(false); }
  };
  const togglePublish = async (course) => {
    try { await api.patch(`/admin/courses/${course._id}/publish`); notify(course.status === 'published' ? 'Course moved to drafts.' : 'Course published.'); await load(); }
    catch (issue) { notify(messageFrom(issue), 'error'); }
  };
  const remove = async (course) => {
    if (!window.confirm(`Delete “${course.title}”?`)) return;
    try { await api.delete(`/admin/courses/${course._id}`); notify('Course deleted.'); await load(); }
    catch (issue) { notify(messageFrom(issue), 'error'); }
  };
  return <div className="course-admin-layout">
    <form className="admin-editor form-stack" onSubmit={save}>
      <div className="admin-panel-heading"><div><span className="eyebrow">Course studio</span><h2>{editing ? 'Edit course' : 'Add a course'}</h2></div>{editing && <button type="button" className="icon-button" aria-label="Cancel editing" onClick={cancelEdit}><X size={18} /></button>}</div>
      <label>Title<input value={form.title} onChange={(event) => update('title', event.target.value)} minLength="3" maxLength="160" required /></label>
      <label>Description<textarea value={form.description} onChange={(event) => update('description', event.target.value)} rows="6" minLength="20" required /></label>
      <label>Standalone course video URL<input type="url" value={form.videoUrl} onChange={(event) => update('videoUrl', event.target.value)} placeholder="https://res.cloudinary.com/.../video/upload/..." pattern="https://res\.cloudinary\.com/.+/video/upload/.+" title="Enter an HTTPS Cloudinary video URL" required /><small className="helper-text">This main video stays separate from lesson videos and is available after payment approval.</small></label>
      <label>Course thumbnail URL<input type="url" value={form.thumbnailUrl} onChange={(event) => update('thumbnailUrl', event.target.value)} placeholder="https://res.cloudinary.com/.../image/upload/..." pattern="https://res\.cloudinary\.com/.+/image/upload/.+" title="Enter a separate HTTPS Cloudinary image URL" /><small className="helper-text">Use a separate image asset. It is shown before purchase; video frames are not valid thumbnails.</small></label>
      <fieldset className="editor-fieldset"><legend>Modules and lesson videos</legend><p className="helper-text">Organize the course into modules, then add a separate video to each lesson.</p>{form.modules.map((module, moduleIndex) => <section className="module-editor" key={moduleIndex}><div className="module-heading"><label>Module title<input value={module.title} onChange={(event) => updateModule(moduleIndex, 'title', event.target.value)} maxLength="160" required /></label><button type="button" className="small-action" onClick={() => removeModule(moduleIndex)} aria-label={`Remove module ${moduleIndex + 1}`}><Trash2 size={15} /> Remove</button></div>{module.lessons.map((lesson, lessonIndex) => <div className="lesson-editor" key={lessonIndex}><label>Lesson title<input value={lesson.title} onChange={(event) => updateLesson(moduleIndex, lessonIndex, 'title', event.target.value)} maxLength="160" required /></label><label>Lesson description<textarea rows="2" value={lesson.description || ''} onChange={(event) => updateLesson(moduleIndex, lessonIndex, 'description', event.target.value)} /></label><div className="lesson-upload"><label className="upload-label"><Upload size={15} />{lesson.video?.publicId ? 'Replace lesson video' : 'Upload lesson video'}<input type="file" accept="video/mp4,video/webm,video/quicktime" disabled={busy} onChange={(event) => { const file = event.target.files[0]; event.target.value = ''; if (file) uploadLessonVideo(file, moduleIndex, lessonIndex); }} /></label>{lesson.video?.publicId && <span className="lesson-upload-status">Uploaded · {lesson.video.format?.toUpperCase() || 'VIDEO'}</span>}<button type="button" className="small-action" onClick={() => removeLesson(moduleIndex, lessonIndex)} aria-label={`Remove lesson ${lessonIndex + 1}`}><Trash2 size={14} /></button></div></div>)}<button type="button" className="button button-outline small-button add-lesson-button" onClick={() => addLesson(moduleIndex)}><Plus size={14} /> Add lesson</button></section>)}<small className="helper-text">MP4, WebM, or MOV · max 120 MB per video</small><button type="button" className="button button-outline small-button" onClick={addModule}><Plus size={14} /> Add module</button></fieldset>
      <label>Category<input value={form.category} onChange={(event) => update('category', event.target.value)} minLength="2" maxLength="80" placeholder="For example: Design" required /><small className="helper-text">New category names are created automatically.</small></label>
      {editing && <><div className="form-pair"><label>Regular price (₹)<input type="number" min="0" step="1" value={form.regularPrice} onChange={(event) => update('regularPrice', event.target.value)} required /></label><label>Discount price (₹)<input type="number" min="0" step="1" value={form.discountPrice} onChange={(event) => update('discountPrice', event.target.value)} /></label></div><label>Publish status<select value={form.status} onChange={(event) => update('status', event.target.value)}><option value="draft">Draft</option><option value="published">Published</option></select></label></>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="button button-dark" disabled={busy}>{busy ? 'Working…' : editing ? 'Save changes' : 'Add course'}{!busy && (editing ? <ArrowRight size={16} /> : <Plus size={16} />)}</button>
      {!editing && <small className="helper-text">New courses are saved as drafts at ₹0. Edit to set pricing before publishing.</small>}
    </form>
    <section className="course-list-admin"><div className="admin-panel-heading"><div><span className="eyebrow">Published and drafts</span><h2>All courses</h2></div></div>
      {error && !editing && <InlineError message={error} retry={load} />}
      {loading ? <div className="skeleton skeleton-line" /> : courses.length ? courses.map((course) => <article className="admin-course-row" key={course._id}><div><span className="eyebrow">{course.category?.name} · {course.status}</span><h3>{course.title}</h3><small><Price value={course.discountPrice ?? course.regularPrice} /></small></div><div className="course-admin-actions"><button className="button button-outline small-button" onClick={() => startEdit(course)} aria-label={`Edit ${course.title}`}><Pencil size={14} /> Edit</button><button className="button button-outline small-button" onClick={() => togglePublish(course)} disabled={course.status === 'draft' && (course.discountPrice ?? course.regularPrice) <= 0} title={course.status === 'draft' && (course.discountPrice ?? course.regularPrice) <= 0 ? 'Set a price in Edit before publishing' : undefined}>{course.status === 'published' ? 'Unpublish' : 'Publish'}</button><button className="icon-button danger-icon" onClick={() => remove(course)} aria-label={`Delete ${course.title}`}><Trash2 size={16} /></button></div></article>) : <EmptyState title="No courses yet" copy="Add a course using the four fields above." />}
    </section>
  </div>;
}
