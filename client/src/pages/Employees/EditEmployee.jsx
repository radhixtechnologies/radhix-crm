import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { employeeService } from '../../services/employeeService';
import { useAuth } from '../../context/AuthContext';
import EmployeeForm from '../../components/Employees/EditEmployeeForm';
import Loader from '../../components/common/Loader';
import '../../styles/forms.css';

const EditEmployee = () => {
    const { user, updateUser } = useAuth();
    const { id } = useParams();
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [employee, setEmployee] = useState(null);
    const navigate = useNavigate();

    useEffect(() => {
        let active = true;
        const fetchEmployee = async () => {
            try {
                setLoading(true);
                const response = await employeeService.getEmployee(id);
                if (!active) return;
                if (!response.data.success || !response.data.data) throw new Error();
                if (response.data.success) {
                    setEmployee(response.data.data);
                }
            } catch (error) {
                if (!active) return;
                console.error('Error fetching employee:', error);
                alert('Error fetching employee details');
                navigate('/employees');
            } finally {
                if (active) setLoading(false);
            }
        };

        fetchEmployee();
        return () => { active = false; };
    }, [id, navigate]);

    const handleSubmit = async (formData) => {
        try {
            setSubmitting(true);
            const result = await employeeService.updateEmployee(employee._id, formData);
            if (!result.data?.success) throw new Error(result.data?.message || 'Unable to save changes');
            const linked = result.data.data.user;
            if (linked?._id && linked._id === user?._id) {
                updateUser({ ...user, name: linked.name, email: linked.email });
            }
            alert('Employee updated successfully!');
            navigate(`/employees/${employee._id}`);
        } catch (error) {
            const errorMessage = error.response?.data?.message || error.message || 'Error updating employee';
            alert(errorMessage);
        } finally {
            setSubmitting(false);
        }
    };

    if (loading || !employee) return <Loader />;

    return (
        <div className="fade-in edit-employee-page">
            <div className="page-header">
                <h1 className="page-title">Edit Employee</h1>
                <p className="page-subtitle">Update profile for {employee?.user?.name || 'Employee'}</p>
            </div>

            <div className="page-content">
                <EmployeeForm
                    key={employee._id}
                    onCancel={() => navigate(-1)}
                    onSubmit={handleSubmit}
                    loading={submitting}
                    initialData={employee}
                />
            </div>
        </div>
    );
};

export default EditEmployee;
