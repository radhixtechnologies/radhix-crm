import { useState, useEffect } from 'react';
import { FiX } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { employeeService } from '../../services/employeeService';
import dayjs from 'dayjs';
import './TaskDrawer.css';

const TaskDrawer = ({ isOpen, onClose, onTaskCreated, task }) => {
    const { isAdmin, isSuperAdmin } = useAuth();
    const [employees, setEmployees] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [formData, setFormData] = useState(() => ({
        title: task?.title || '',
        description: task?.description || '',
        assignedTo: task?.assignedTo?._id || '',
        priority: task?.priority || 'medium',
        dueDate: task?.dueDate ? dayjs(task.dueDate).format('YYYY-MM-DD') : '',
    }));

    useEffect(() => {
        if (isOpen && !task && (isAdmin || isSuperAdmin)) fetchEmployees();
    }, [isOpen, task, isAdmin, isSuperAdmin]);

    const fetchEmployees = async () => {
        try {
            const response = await employeeService.getEmployees();
            if (response.data.success) {
                const rows = response.data.data;
                setEmployees(Array.isArray(rows) ? rows : rows?.employees || []);
            }
        } catch (error) {
            setError(error.response?.data?.message || 'Could not load employees.');
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (loading) return;
        const { title, description, priority, dueDate, assignedTo } = formData;
        if (!title.trim()) return setError('Enter a task title.');
        setLoading(true);
        setError('');
        try {
            const fields = { title: title.trim(), description: description.trim(), priority, dueDate };
            if (task) {
                await employeeService.updateTask(task._id, fields);
            } else {
                await employeeService.createTask(assignedTo ? { ...fields, assignedTo } : fields);
            }
            onClose();
            onTaskCreated?.();
        } catch (err) {
            setError(err.response?.data?.message || 'Could not save the task. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleClose = () => {
        if (!loading) onClose();
    };

    if (!isOpen) return null;

    return (
        <>
            {/* Overlay */}
            <div className="task-drawer-overlay" onClick={handleClose} />

            {/* Drawer */}
            <div className="task-drawer">
                {/* Header */}
                <div className="task-drawer-header">
                    <h3>{task ? 'Edit Task' : 'Create New Task'}</h3>
                    <button
                        type="button"
                        className="task-drawer-close"
                        onClick={handleClose}
                        aria-label="Close"
                    >
                        <FiX size={20} />
                    </button>
                </div>

                {/* Form Content */}
                <form onSubmit={handleSubmit} className="task-drawer-form">
                    <div className="task-drawer-content">
                        {/* Task Title */}
                        <div className="task-form-group">
                            <label className="task-form-label">
                                Task Title <span className="required">*</span>
                            </label>
                            <input
                                type="text"
                                className="task-form-input"
                                value={formData.title}
                                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                                placeholder="Enter task title"
                                required
                                autoFocus
                            />
                        </div>

                        {/* Description */}
                        <div className="task-form-group">
                            <label className="task-form-label">Description</label>
                            <textarea
                                className="task-form-textarea"
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                placeholder="Add task description (optional)"
                                rows={4}
                            />
                        </div>

                        {/* Assign To - Only for Admin/Super Admin */}
                        {task ? null : (isAdmin || isSuperAdmin) ? (
                            <div className="task-form-group">
                                <label className="task-form-label">
                                    Assign To <span className="required">*</span>
                                </label>
                                <select
                                    className="task-form-select"
                                    value={formData.assignedTo}
                                    onChange={(e) => setFormData({ ...formData, assignedTo: e.target.value })}
                                    required
                                >
                                    <option value="">Select Employee</option>
                                    {employees.map((emp) => (
                                        <option key={emp._id} value={emp._id}>
                                            {emp.employeeId} - {emp.user?.name || 'N/A'}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : (
                            <div className="task-form-group">
                                <label className="task-form-label">Assign To</label>
                                <div className="task-form-readonly">
                                    <input
                                        type="text"
                                        className="task-form-input"
                                        value="Myself"
                                        disabled
                                    />
                                    <small className="task-form-hint">
                                        Tasks you create will be automatically assigned to you
                                    </small>
                                </div>
                            </div>
                        )}

                        {/* Priority */}
                        <div className="task-form-group">
                            <label className="task-form-label">
                                Priority <span className="required">*</span>
                            </label>
                            <select
                                className="task-form-select"
                                value={formData.priority}
                                onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                                required
                            >
                                <option value="low">Low</option>
                                <option value="medium">Medium</option>
                                <option value="high">High</option>
                                <option value="urgent">Urgent</option>
                            </select>
                        </div>

                        {/* Due Date */}
                        <div className="task-form-group">
                            <label className="task-form-label">
                                Due Date <span className="required">*</span>
                            </label>
                            <input
                                type="date"
                                className="task-form-input"
                                value={formData.dueDate}
                                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                                min={task ? undefined : dayjs().format('YYYY-MM-DD')}
                                required
                            />
                        </div>

                        {error && <p role="alert" style={{ color: 'var(--error)' }}>{error}</p>}
                    </div>

                    {/* Footer */}
                    <div className="task-drawer-footer">
                        <button
                            type="button"
                            className="task-btn task-btn-secondary"
                            onClick={handleClose}
                            disabled={loading}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="task-btn task-btn-primary"
                            disabled={loading}
                        >
                            {loading ? 'Saving...' : task ? 'Save changes' : 'Create Task'}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
};

export default TaskDrawer;
