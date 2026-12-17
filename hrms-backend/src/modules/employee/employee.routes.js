const express = require('express');
const controller = require('./employee.controller');

const router = express.Router({ mergeParams: true });

// Departments within workspace
router.get('/departments', controller.listDepartments);
router.post('/departments', controller.createDepartment);
router.patch('/departments/:departmentId', controller.updateDepartment);
router.delete('/departments/:departmentId', controller.deleteDepartment);

// Employees within workspace
router.get('/', controller.listEmployees);
router.post('/', controller.createEmployee);
router.post('/from-users', controller.importFromAuthUsers);
router.get('/:employeeId', controller.getEmployee);
router.patch('/:employeeId', controller.updateEmployee);
router.delete('/:employeeId', controller.deleteEmployee);

module.exports = router;
