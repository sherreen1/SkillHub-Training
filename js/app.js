/**
 * SkillHub Application Logic
 * Modularized for better maintainability and concern separation.
 */

// ==========================================
// 1. DATA STORE SERVICE (LocalStorage Wrapper)
// ==========================================
const DataStore = {
    get(key, defaultValue = []) {
        const data = localStorage.getItem(key);
        return data ? JSON.parse(data) : defaultValue;
    },

    set(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    },

    // --- Users (ApplicationUser) ---
    // User: { id, fullName, email, password, role, profileImage, createdAt }
    getUsers: () => DataStore.get('users'),
    addUser: (user) => {
        const users = DataStore.getUsers();
        users.push(user);
        DataStore.set('users', users);
    },

    getCurrentUser: () => {
        const data = localStorage.getItem('currentUser');
        return data ? JSON.parse(data) : null;
    },
    setCurrentUser: (user) => DataStore.set('currentUser', user),
    removeCurrentUser: () => localStorage.removeItem('currentUser'),

    // --- Courses (Course) ---
    // Course: { id, title, description, price, thumbnailPath, pdfPath, isPublished, createdAt, trainerId }
    getCourses: () => DataStore.get('courses'),
    saveCourse: (course) => {
        const courses = DataStore.getCourses();
        const existingIndex = courses.findIndex(c => c.id === course.id);

        if (existingIndex >= 0) {
            courses[existingIndex] = course;
        } else {
            courses.push(course);
        }
        DataStore.set('courses', courses);
    },
    deleteCourse: (id) => {
        const courses = DataStore.getCourses().filter(c => c.id !== id);
        DataStore.set('courses', courses);
        // Cleanup related data
        const enrollments = DataStore.getEnrollments().filter(e => e.courseId !== id);
        DataStore.set('enrollments', enrollments);
    },

    // --- Enrollments (Enrollment) ---
    // Enrollment: { traineeId, courseId, enrolledAt, isPaid, paymentId }
    getEnrollments: () => DataStore.get('enrollments'),
    addEnrollment: (enrollment) => {
        const list = DataStore.getEnrollments();
        list.push(enrollment);
        DataStore.set('enrollments', list);
        // Trigger storage event for realtime updates
        window.dispatchEvent(new Event('storage'));
    },

    // --- Payments (Payment) ---
    // Payment: { id, amount, status, transactionId, provider, paymentDate, userId, courseId }
    getPayments: () => DataStore.get('payments'),
    addPayment: (payment) => {
        const list = DataStore.getPayments();
        list.push(payment);
        DataStore.set('payments', list);
    },

    // --- Notifications (Notification) ---
    // Notification: { id, title, message, isRead, createdAt, userId }
    getNotifications: () => DataStore.get('notifications'),
    addNotification: (notification) => {
        const list = DataStore.getNotifications();
        list.push(notification);
        DataStore.set('notifications', list);
    },
    markNotificationAsRead: (id) => {
        const list = DataStore.getNotifications();
        const notification = list.find(n => n.id === id);
        if (notification) {
            notification.isRead = true;
            DataStore.set('notifications', list);
        }
    }
};

// ==========================================
// 2. NOTIFICATION SERVICE & SIMULATION
// ==========================================
const NotificationService = {
    // Simulate SignalR: "Send to All Trainees"
    notifyAllTrainees: (title, message) => {
        const users = DataStore.getUsers().filter(u => u.role === 'trainee');
        const notifications = DataStore.getNotifications();

        users.forEach(user => {
            notifications.push({
                id: crypto.randomUUID(),
                title: title,
                message: message,
                isRead: false,
                createdAt: new Date().toISOString(),
                userId: user.id
            });
        });

        DataStore.set('notifications', notifications);

        // Force update in current window
        window.dispatchEvent(new Event('storage'));
    },

    getUserNotifications: (userId) => {
        return DataStore.getNotifications()
            .filter(n => n.userId === userId)
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    },

    getUnreadCount: (userId) => {
        return DataStore.getNotifications()
            .filter(n => n.userId === userId && !n.isRead).length;
    }
};

// ==========================================
// 3. AUTHENTICATION SERVICE
// ==========================================
const AuthService = {
    register: (name, email, password, role) => {
        const users = DataStore.getUsers();
        if (users.find(u => u.email === email)) {
            throw new Error('Email already registered.');
        }

        const newUser = {
            id: crypto.randomUUID(),
            fullName: name,
            email,
            password,
            role,
            profileImage: null,
            createdAt: new Date().toISOString()
        };

        DataStore.addUser(newUser);
        return newUser;
    },

    login: (email, password) => {
        const users = DataStore.getUsers();
        const user = users.find(u => u.email === email && u.password === password);

        if (!user) throw new Error('Invalid email or password.');

        DataStore.setCurrentUser(user);
        return user;
    },

    logout: () => {
        DataStore.removeCurrentUser();
        window.location.href = 'index.html';
    },

    guard: (requiredRole) => {
        const user = DataStore.getCurrentUser();
        if (!user) {
            window.location.href = 'index.html';
            return null;
        }
        if (requiredRole && user.role !== requiredRole) {
            window.location.href = 'index.html';
            return null;
        }
        return user;
    }
};

// ==========================================
// 4. UTILITIES
// ==========================================
const Utils = {
    fileToBase64: (file) => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = () => resolve(reader.result);
            reader.onerror = error => reject(error);
        });
    },

    formatCurrency: (amount) => {
        return new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(amount);
    },

    getQueryParam: (param) => {
        return new URLSearchParams(window.location.search).get(param);
    }
};

// ==========================================
// 4. PAGE LOGIC HANDLERS
// ==========================================
const App = {
    init: () => {
        const path = window.location.pathname;

        if (path.includes('index.html') || path.endsWith('/')) {
            App.handleAuthPage();
        } else if (path.includes('trainer-dashboard.html')) {
            App.handleTrainerDashboard();
        } else if (path.includes('trainee-dashboard.html')) {
            App.handleTraineeDashboard();
        } else if (path.includes('course-details.html')) {
            App.handleCourseDetails();
        } else if (path.includes('payment.html')) {
            App.handlePaymentPage();
        }

        // Global Logout Listener
        // Use event delegation for dynamically added logout buttons if needed, 
        // but here ID usually exists in static nav.
        const logoutBtn = document.getElementById('logout') || document.querySelector("button[onclick='logout()']");
        if (logoutBtn) {
            // Remove inline onclick from HTML if present to keep JS clean, or just override
            logoutBtn.onclick = (e) => {
                e.preventDefault();
                AuthService.logout();
            };
        }
    },

    // --- AUTH PAGE ---
    handleAuthPage: () => {
        // If already logged in, redirect
        const user = DataStore.getCurrentUser();
        if (user) {
            window.location.href = user.role === 'trainer' ? 'trainer-dashboard.html' : 'trainee-dashboard.html';
            return;
        }

        const loginForm = document.getElementById('loginForm');
        const registerForm = document.getElementById('registerForm');

        if (loginForm) {
            loginForm.onsubmit = (e) => {
                e.preventDefault();
                const email = document.getElementById('loginEmail').value.trim();
                const password = document.getElementById('loginPassword').value.trim();

                try {
                    const user = AuthService.login(email, password);
                    window.location.href = user.role === 'trainer' ? 'trainer-dashboard.html' : 'trainee-dashboard.html';
                } catch (err) {
                    alert(err.message);
                }
            };
        }

        if (registerForm) {
            registerForm.onsubmit = (e) => {
                e.preventDefault();
                const name = document.getElementById('registerName').value.trim();
                const email = document.getElementById('registerEmail').value.trim();
                const password = document.getElementById('registerPassword').value.trim();
                const role = document.getElementById('role').value;

                try {
                    AuthService.register(name, email, password, role);
                    alert('Registration successful! Please login.');
                    // Switch to login tab safely (Bootstrap specific)
                    const loginTab = document.querySelector('button[data-bs-target="#login"]');
                    if (loginTab) {
                        const tab = new bootstrap.Tab(loginTab);
                        tab.show();
                    }
                    registerForm.reset();
                } catch (err) {
                    alert(err.message);
                }
            };
        }
    },

    // --- TRAINER DASHBOARD ---
    handleTrainerDashboard: () => {
        const user = AuthService.guard('trainer');
        if (!user) return;

        App.renderTrainerCourses(user.id);

        window.saveCourse = async () => {
            const title = document.getElementById('courseTitle').value.trim();
            const desc = document.getElementById('courseDescription').value.trim();
            const price = parseFloat(document.getElementById('coursePrice').value || 0);
            const isPublished = document.getElementById('coursePublished').checked;

            const imgFile = document.getElementById('courseImage').files[0];
            const pdfFile = document.getElementById('coursePdf').files[0];

            let imageBase64 = null;
            let pdfBase64 = null;

            if (imgFile) imageBase64 = await Utils.fileToBase64(imgFile);
            if (pdfFile) pdfBase64 = await Utils.fileToBase64(pdfFile);

            // Access edit ID from a data attribute or global variable
            const editId = document.getElementById('courseModal').dataset.editId;
            let course;

            if (editId) {
                // Edit Mode
                const existing = DataStore.getCourses().find(c => c.id == editId);
                course = {
                    ...existing,
                    title,
                    description: desc,
                    price,
                    thumbnailPath: imageBase64 || existing.thumbnailPath,
                    pdfPath: pdfBase64 || existing.pdfPath,
                    isPublished,
                    updatedAt: new Date().toISOString()
                };
                DataStore.saveCourse(course);
            } else {
                // Create Mode
                course = {
                    id: Date.now(), // Simple ID
                    trainerId: user.id,
                    title,
                    description: desc,
                    price,
                    thumbnailPath: imageBase64,
                    pdfPath: pdfBase64,
                    isPublished,
                    createdAt: new Date().toISOString()
                };
                DataStore.saveCourse(course);

                // Notify Trainees if published
                if (isPublished) {
                    NotificationService.notifyAllTrainees(
                        "New Course Available",
                        `Check out the new course: "${title}"`
                    );
                }
            }

            // Reset & Close Modal
            document.querySelector('#courseModal form').reset();
            delete document.getElementById('courseModal').dataset.editId;
            document.querySelector('#courseModal .modal-title').innerText = "Add / Edit Course";
            // Reset checkbox default
            document.getElementById('coursePublished').checked = true;

            const modalEl = document.getElementById('courseModal');
            const modal = bootstrap.Modal.getInstance(modalEl);
            modal.hide();

            App.renderTrainerCourses(user.id);
        };

        window.deleteCourse = (id) => {
            if (confirm('Are you sure you want to delete this course?')) {
                DataStore.deleteCourse(id);
                App.renderTrainerCourses(user.id);
            }
        };

        window.editCourse = (id) => {
            const course = DataStore.getCourses().find(c => c.id === id);
            if (!course) return;

            document.getElementById('courseTitle').value = course.title;
            document.getElementById('courseDescription').value = course.description;
            document.getElementById('coursePrice').value = course.price;
            document.getElementById('coursePublished').checked = course.isPublished;

            // Set Edit ID
            document.getElementById('courseModal').dataset.editId = id;
            document.querySelector('#courseModal .modal-title').innerText = "Edit Course";

            const modal = new bootstrap.Modal(document.getElementById('courseModal'));
            modal.show();
        };

        window.viewStudents = (id) => {
            const enrollments = DataStore.getEnrollments().filter(e => e.courseId === id);
            const list = document.getElementById('studentsModalBody');

            if (enrollments.length === 0) {
                list.innerHTML = '<li class="list-group-item text-muted text-center py-3">No students enrolled yet.</li>';
            } else {
                list.innerHTML = enrollments.map(e => `
                    <li class="list-group-item d-flex justify-content-between align-items-center">
                        <span>${e.studentName}</span>
                        <span class="badge bg-success rounded-pill">Paid</span>
                    </li>
                `).join('');
            }

            const modal = new bootstrap.Modal(document.getElementById('studentsModal'));
            modal.show();
        };

        // Reset modal on close
        document.getElementById('courseModal')?.addEventListener('hidden.bs.modal', () => {
            document.querySelector('#courseModal form').reset();
            delete document.getElementById('courseModal').dataset.editId;
            document.querySelector('#courseModal .modal-title').innerText = "Add / Edit Course";
            document.getElementById('coursePublished').checked = true;
        });

        // --- COURSE EDITOR LOGIC ---
        let currentCourseId = null;

        App.openEditor = (courseId) => {
            currentCourseId = courseId;
            const course = DataStore.getCourses().find(c => c.id === courseId);
            if (!course) return;

            document.getElementById('coursesList').classList.add('d-none');
            document.getElementById('courseEditor').classList.remove('d-none');
            document.querySelector('header').classList.add('d-none'); // Hide main header

            document.getElementById('editorCourseTitle').innerText = `Editing: ${course.title}`;
            App.renderSections();
        };

        App.closeEditor = () => {
            currentCourseId = null;
            document.getElementById('coursesList').classList.remove('d-none');
            document.getElementById('courseEditor').classList.add('d-none');
            document.querySelector('header').classList.remove('d-none');
            App.renderTrainerCourses(user.id);
        };

        App.renderSections = () => {
            if (!currentCourseId) return;
            const course = DataStore.getCourses().find(c => c.id === currentCourseId);
            const sections = course.sections || [];
            const container = document.getElementById('editorSections');

            if (sections.length === 0) {
                container.innerHTML = '<div class="text-center text-muted py-5">No sections yet. Add one to start!</div>';
                return;
            }

            container.innerHTML = sections.map((section, index) => `
                <div class="accordion-item mb-3 border rounded overflow-hidden">
                    <h2 class="accordion-header" id="heading${section.id}">
                        <button class="accordion-button ${index === 0 ? '' : 'collapsed'} bg-light" type="button" data-bs-toggle="collapse" data-bs-target="#collapse${section.id}">
                            <div class="d-flex justify-content-between w-100 me-3 align-items-center">
                                <span class="fw-bold">${section.title}</span>
                                <div class="d-flex gap-2">
                                    <span class="badge bg-secondary rounded-pill">${(section.lessons || []).length} Lessons</span>
                                    <div onclick="event.stopPropagation()">
                                        <button class="btn btn-sm btn-link text-danger p-0 ms-2" onclick="App.deleteSection('${section.id}')">Delete</button>
                                    </div>
                                </div>
                            </div>
                        </button>
                    </h2>
                    <div id="collapse${section.id}" class="accordion-collapse collapse ${index === 0 ? 'show' : ''}" data-bs-parent="#sectionsAccordion">
                        <div class="accordion-body bg-white">
                            <ul class="list-group list-group-flush mb-3">
                                ${(section.lessons || []).map(lesson => `
                                    <li class="list-group-item d-flex justify-content-between align-items-center">
                                        <div>
                                            <i class="bi bi-play-circle me-2"></i>
                                            ${lesson.title}
                                            <span class="text-muted small ms-2">(${lesson.duration || 0}m)</span>
                                        </div>
                                        <button class="btn btn-sm btn-outline-danger" onclick="App.deleteLesson('${section.id}', '${lesson.id}')">&times;</button>
                                    </li>
                                `).join('')}
                                ${(!section.lessons || section.lessons.length === 0) ? '<li class="list-group-item text-muted small fst-italic">No lessons in this section.</li>' : ''}
                            </ul>
                            <button class="btn btn-sm btn-outline-primary" onclick="App.addLesson('${section.id}')">+ Add Lesson</button>
                        </div>
                    </div>
                </div>
            `).join('');
        };

        App.addSection = () => {
            document.getElementById('sectionId').value = '';
            document.getElementById('sectionTitle').value = '';
            const modal = new bootstrap.Modal(document.getElementById('sectionModal'));
            modal.show();
        };

        App.saveSection = () => {
            const title = document.getElementById('sectionTitle').value.trim();
            if (!title) return;

            const course = DataStore.getCourses().find(c => c.id === currentCourseId);
            if (!course.sections) course.sections = [];

            course.sections.push({
                id: crypto.randomUUID(),
                title: title,
                lessons: []
            });

            DataStore.saveCourse(course);
            bootstrap.Modal.getInstance(document.getElementById('sectionModal')).hide();
            App.renderSections();
        };

        App.deleteSection = (sectionId) => {
            if (!confirm("Delete this section and all its lessons?")) return;
            const course = DataStore.getCourses().find(c => c.id === currentCourseId);
            course.sections = course.sections.filter(s => s.id !== sectionId);
            DataStore.saveCourse(course);
            App.renderSections();
        };

        App.addLesson = (sectionId) => {
            document.getElementById('lessonSectionId').value = sectionId;
            document.getElementById('lessonId').value = '';
            document.getElementById('lessonTitle').value = '';
            document.getElementById('lessonUrl').value = '';
            document.getElementById('lessonDuration').value = '';

            const modal = new bootstrap.Modal(document.getElementById('lessonModal'));
            modal.show();
        };

        App.saveLesson = () => {
            const sectionId = document.getElementById('lessonSectionId').value;
            const title = document.getElementById('lessonTitle').value.trim();
            const url = document.getElementById('lessonUrl').value.trim();
            const duration = document.getElementById('lessonDuration').value;

            if (!title || !url) return;

            const course = DataStore.getCourses().find(c => c.id === currentCourseId);
            const section = course.sections.find(s => s.id === sectionId);

            if (section) {
                if (!section.lessons) section.lessons = [];
                section.lessons.push({
                    id: crypto.randomUUID(),
                    title,
                    url,
                    duration
                });
                DataStore.saveCourse(course);
                bootstrap.Modal.getInstance(document.getElementById('lessonModal')).hide();
                App.renderSections();
            }
        };

        App.deleteLesson = (sectionId, lessonId) => {
            if (!confirm("Delete this lesson?")) return;
            const course = DataStore.getCourses().find(c => c.id === currentCourseId);
            const section = course.sections.find(s => s.id === sectionId);
            if (section) {
                section.lessons = section.lessons.filter(l => l.id !== lessonId);
                DataStore.saveCourse(course);
                App.renderSections();
            }
        };
    },

    renderTrainerCourses: (trainerId) => {
        const courses = DataStore.getCourses().filter(c => c.trainerId === trainerId);
        const container = document.getElementById('coursesList');

        if (courses.length === 0) {
            container.innerHTML = `
                <div class="col-12 text-center py-5">
                    <p class="text-muted mb-0">You haven't created any courses yet.</p>
                </div>`;
            return;
        }

        container.innerHTML = courses.map(c => {
            const studentCount = DataStore.getEnrollments().filter(e => e.courseId === c.id).length;
            const img = c.thumbnailPath || 'https://placehold.co/600x400?text=No+Image';
            const statusBadge = c.isPublished
                ? '<span class="badge bg-success">Published</span>'
                : '<span class="badge bg-secondary">Draft</span>';

            return `
            <div class="col-md-6 col-lg-4">
                <div class="card h-100">
                    <img src="${img}" class="card-img-top" alt="${c.title}">
                    <div class="card-body">
                        <div class="d-flex justify-content-between align-items-start mb-2">
                            <h5 class="card-title mb-0 text-truncate" style="max-width: 60%;">${c.title}</h5>
                            <div class="d-flex flex-column align-items-end gap-1">
                                <span class="badge bg-primary rounded-pill">${Utils.formatCurrency(c.price)}</span>
                                ${statusBadge}
                            </div>
                        </div>
                        <p class="card-text text-muted small text-truncate">${c.description}</p>
                        
                        <div class="d-flex align-items-center gap-2 text-sm text-secondary mb-3">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-people" viewBox="0 0 16 16">
                                <path d="M15 14s1 0 1-1-1-4-5-4-5 3-5 4 1 1 1 1zm-7.978-1A.261.261 0 0 1 7 12.996c.001-.264.167-1.03.76-1.72C8.312 10.629 9.282 10 11 10c1.717 0 2.687.63 3.24 1.276.593.69.758 1.457.76 1.72l-.008.002a.274.274 0 0 1-.014.002H7.022ZM11 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4m3-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0M6.936 9.28a5.88 5.88 0 0 0-1.23-.247A7.35 7.35 0 0 0 5 9c-4 0-5 3-5 4 0 .667.333 1 1 1h4.216A2.238 2.238 0 0 1 5 13c0-1.01.377-2.042 1.09-2.904.243-.294.526-.569.846-.816M4.92 10A5.493 5.493 0 0 0 4 13H1c0-.26.164-1.03.76-1.724.545-.636 1.492-1.256 3.16-1.275ZM1.5 5.5a3 3 0 1 1 6 0 3 3 0 0 1-6 0m3-2a2 2 0 1 0 0 4 2 2 0 0 0 0-4"/>
                            </svg>
                            ${studentCount} Students
                        </div>

                        <div class="d-flex gap-2">
                            <button class="btn btn-sm btn-outline-primary flex-grow-1" onclick="editCourse(${c.id})">
                                <i class="bi bi-pencil me-1"></i> Edit
                            </button>
                            <button class="btn btn-sm btn-outline-info flex-grow-1" onclick="App.openEditor(${c.id})">
                                <i class="bi bi-collection-play me-1"></i> Content
                            </button>
                            <button class="btn btn-sm btn-outline-success flex-grow-1" onclick="viewStudents(${c.id})">
                                <i class="bi bi-people me-1"></i> Students
                            </button>
                            <button class="btn btn-sm btn-outline-danger" onclick="deleteCourse(${c.id})">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-trash" viewBox="0 0 16 16">
                                    <path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5m3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0z"/>
                                    <path d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4zM2.5 3h11V2h-11z"/>
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>
            </div>`;
        }).join('');
    },

    // --- TRAINEE DASHBOARD ---
    handleTraineeDashboard: () => {
        const user = AuthService.guard('trainee');
        if (!user) return;

        // 1. Render Notifications
        const renderNotifications = () => {
            const notifications = NotificationService.getUserNotifications(user.id);
            const unreadCount = NotificationService.getUnreadCount(user.id);

            const badge = document.getElementById('notificationBadge');
            const list = document.getElementById('notificationList');
            const countText = document.getElementById('unreadCountText');

            if (unreadCount > 0) {
                badge.textContent = unreadCount;
                badge.classList.remove('d-none');
            } else {
                badge.classList.add('d-none');
            }
            countText.textContent = `${unreadCount} unread`;

            if (notifications.length === 0) {
                list.innerHTML = '<div class="text-center py-4 text-muted small">No notifications</div>';
            } else {
                list.innerHTML = notifications.map(n => `
                    <div class="p-3 border-bottom ${n.isRead ? '' : 'bg-light-slate'}" onclick="markRead('${n.id}')" style="cursor:pointer">
                        <div class="d-flex justify-content-between mb-1">
                            <strong class="small text-truncate" style="max-width: 200px;">${n.title}</strong>
                            <small class="text-secondary" style="font-size: 0.75rem;">
                                ${new Date(n.createdAt).toLocaleDateString()}
                            </small>
                        </div>
                        <p class="mb-0 small text-secondary lh-sm">${n.message}</p>
                    </div>
                `).join('');
            }
        };

        window.markRead = (id) => {
            DataStore.markNotificationAsRead(id);
            // Re-render handled by storage event or manual call
            renderNotifications();
        };

        // Initial Render
        renderNotifications();
        App.renderTraineeCourses(user.id);

        // Listen for Real-Time Updates (SignalR Simulation)
        window.addEventListener('storage', () => {
            renderNotifications();
            App.renderTraineeCourses(user.id);
        });
    },

    renderTraineeCourses: (userId) => {
        const allCourses = DataStore.getCourses().filter(c => c.isPublished);
        const enrollments = DataStore.getEnrollments().filter(e => e.userId === userId);
        const enrolledCourseIds = enrollments.map(e => e.courseId);

        // Split courses
        const myCourses = allCourses.filter(c => enrolledCourseIds.includes(c.id));
        const availableCourses = allCourses.filter(c => !enrolledCourseIds.includes(c.id));

        // Render My Learning
        const myLearningSection = document.getElementById('myLearningSection');
        const myCoursesList = document.getElementById('myCoursesList');

        if (myCourses.length > 0) {
            myLearningSection.style.display = 'block';
            myCoursesList.innerHTML = myCourses.map(c => App.createCourseCard(c, true)).join('');
        } else {
            myLearningSection.style.display = 'none';
        }

        // Render Available Courses
        const availableContainer = document.getElementById('availableCourses');
        if (availableCourses.length === 0) {
            availableContainer.innerHTML = '<div class="col-12 text-center py-5 text-muted">No new courses available at the moment.</div>';
        } else {
            availableContainer.innerHTML = availableCourses.map(c => App.createCourseCard(c, false)).join('');
        }
    },

    createCourseCard: (c, isEnrolled) => {
        const img = c.thumbnailPath || 'https://placehold.co/600x400?text=Course+Image';
        const actionBtn = isEnrolled
            ? `<a href="course-details.html?id=${c.id}" class="btn btn-success w-100">Start Learning</a>`
            : `<a href="course-details.html?id=${c.id}" class="btn btn-primary w-100">View Details</a>`;

        return `
            <div class="col-md-6 col-lg-4">
                <div class="card h-100 shadow-sm border-0 hover-lift">
                    <img src="${img}" class="card-img-top" alt="${c.title}" style="height: 200px; object-fit: cover;">
                    <div class="card-body d-flex flex-column">
                        <div class="d-flex justify-content-between align-items-start mb-2">
                            <h5 class="card-title mb-0 text-truncate fw-bold" style="max-width: 65%;" title="${c.title}">${c.title}</h5>
                            <span class="badge bg-light text-primary border rounded-pill">${Utils.formatCurrency(c.price)}</span>
                        </div>
                        <p class="card-text text-secondary small text-truncate mb-4">${c.description}</p>
                        
                        <div class="mt-auto">
                            ${actionBtn}
                        </div>
                    </div>
                </div>
            </div>`;
    },

    // --- COURSE DETAILS ---
    handleCourseDetails: () => {
        const user = AuthService.guard('trainee');
        if (!user) return; // Guard handles redirect

        const courseId = Number(Utils.getQueryParam('id'));
        const course = DataStore.getCourses().find(c => c.id === courseId);

        if (!course) {
            alert("Course not found");
            window.location.href = "trainee-dashboard.html";
            return;
        }

        document.getElementById('courseTitle').innerText = course.title;
        document.getElementById('courseDescription').innerText = course.description;
        document.getElementById('coursePrice').innerText = Utils.formatCurrency(course.price);

        const enrollments = DataStore.getEnrollments();
        const isEnrolled = enrollments.some(e => e.courseId === course.id && e.userId === user.id);

        const payBtn = document.getElementById('payBtn');
        const courseContent = document.getElementById('courseContent');
        const downloadBtn = document.getElementById('downloadPdfBtn');
        const reviewFormContainer = document.getElementById('reviewFormContainer');

        if (isEnrolled) {
            // Hide Payment Sidebar / or just update button
            payBtn.innerText = "Course Enrolled";
            payBtn.classList.replace('btn-primary', 'btn-success');
            payBtn.disabled = true;

            // Show Content
            courseContent.style.display = 'block';

            if (course.pdfPath) {
                downloadBtn.href = course.pdfPath;
                downloadBtn.download = `${course.title}.pdf`;
            } else {
                downloadBtn.classList.add('disabled');
                downloadBtn.innerHTML = 'No PDF Available';
            }

            // Show Review Form
            if (reviewFormContainer) reviewFormContainer.style.display = 'block';

        } else {
            payBtn.onclick = () => {
                window.location.href = `payment.html?id=${courseId}`;
            };
            // Hide Review Form
            if (reviewFormContainer) reviewFormContainer.style.display = 'none';
        }

        // --- Render Content & Reviews ---
        App.renderCourseContent(course, isEnrolled);
        App.renderReviews(course);

        window.playVideo = (url, title) => {
            const container = document.getElementById('videoPlayerContainer');
            const placeholder = document.getElementById('videoPlaceholder');
            const frame = document.getElementById('videoPlayerFrame');

            placeholder.style.display = 'none';
            container.style.display = 'block';

            // Simple check for YouTube to use embed URL
            let secureUrl = url;
            if (url.includes('youtube.com/watch?v=')) {
                const videoId = url.split('v=')[1].split('&')[0];
                secureUrl = `https://www.youtube.com/embed/${videoId}`;
            } else if (url.includes('youtu.be/')) {
                const videoId = url.split('youtu.be/')[1];
                secureUrl = `https://www.youtube.com/embed/${videoId}`;
            }

            frame.src = secureUrl;
            // Scroll to player
            container.scrollIntoView({ behavior: 'smooth' });
        };
    },

    renderCourseContent: (course, isEnrolled) => {
        const accordion = document.getElementById('courseAccordion');
        if (!course.sections || course.sections.length === 0) {
            accordion.innerHTML = '<div class="text-muted">No content available yet.</div>';
            return;
        }

        accordion.innerHTML = course.sections.map((section, index) => `
            <div class="accordion-item">
                <h2 class="accordion-header" id="heading${section.id}">
                    <button class="accordion-button ${index === 0 ? '' : 'collapsed'}" type="button" data-bs-toggle="collapse" data-bs-target="#collapse${section.id}">
                        ${section.title}
                    </button>
                </h2>
                <div id="collapse${section.id}" class="accordion-collapse collapse ${index === 0 ? 'show' : ''}" data-bs-parent="#courseAccordion">
                    <div class="accordion-body p-0">
                        <div class="list-group list-group-flush">
                            ${(section.lessons || []).map(lesson => {
            const lockIcon = isEnrolled ? '<i class="bi bi-play-circle-fill text-primary"></i>' : '<i class="bi bi-lock-fill text-secondary"></i>';
            const clickAction = isEnrolled ? `onclick="playVideo('${lesson.url}', '${lesson.title}')"` : '';
            const cursorStyle = isEnrolled ? 'cursor: pointer;' : 'cursor: not-allowed; opacity: 0.7;';

            return `
                                <div class="list-group-item d-flex align-items-center gap-3 py-3" style="${cursorStyle}" ${clickAction}>
                                    ${lockIcon}
                                    <div class="flex-grow-1">
                                        <h6 class="mb-0">${lesson.title}</h6>
                                        <small class="text-muted">${lesson.duration || 0} mins</small>
                                    </div>
                                </div>`;
        }).join('')}
                        </div>
                    </div>
                </div>
            </div>
        `).join('');
    },

    renderReviews: (course) => {
        const reviews = course.reviews || [];
        const avgRatingEl = document.getElementById('avgRating');
        const avgStarsEl = document.getElementById('avgStars');
        const countEl = document.getElementById('reviewCount');
        const listEl = document.getElementById('reviewsList');

        // Calculate Average
        let avg = 0;
        if (reviews.length > 0) {
            avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
        }

        avgRatingEl.innerText = avg.toFixed(1);
        countEl.innerText = `${reviews.length} Reviews`;

        // Stars Helper
        const getStars = (rating) => {
            return '★'.repeat(Math.round(rating)) + '☆'.repeat(5 - Math.round(rating));
        };
        avgStarsEl.innerText = getStars(avg);

        if (reviews.length === 0) {
            listEl.innerHTML = '<p class="text-muted">No reviews yet. Be the first!</p>';
        } else {
            listEl.innerHTML = reviews.map(r => `
                <div class="d-flex gap-3 mb-4 border-bottom pb-4">
                    <div class="bg-primary text-white rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style="width: 50px; height: 50px; font-weight:bold;">
                        ${r.userName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                        <h6 class="fw-bold mb-1">${r.userName} <span class="text-warning ms-2" style="font-size:0.9em">${getStars(r.rating)}</span></h6>
                        <small class="text-muted d-block mb-2">${new Date(r.date).toLocaleDateString()}</small>
                        <p class="mb-0 text-secondary">${r.comment}</p>
                    </div>
                </div>
            `).join('');
        }

        // Attach Submit Handler to Window for form access
        window.App = App; // Ensure App is global if not already
        App.submitReview = () => {
            const user = DataStore.getCurrentUser();
            if (!user) {
                alert("Please login to leave a review.");
                return;
            }
            // Check enrollment
            const isEnrolled = DataStore.getEnrollments().some(e => e.courseId === course.id && e.userId === user.id);
            if (!isEnrolled) {
                alert("You must be enrolled to leave a review.");
                return;
            }

            const rating = Number(document.getElementById('reviewRating').value);
            const comment = document.getElementById('reviewText').value.trim();

            if (!comment) return;

            const newReview = {
                id: crypto.randomUUID(),
                userId: user.id,
                userName: user.fullName,
                rating,
                comment,
                date: new Date().toISOString()
            };

            if (!course.reviews) course.reviews = [];
            course.reviews.unshift(newReview); // Add to top

            DataStore.saveCourse(course);
            document.querySelector('form').reset();
            App.renderReviews(course);
            alert("Review submitted!");
        };
    },

    // --- PAYMENT PAGE ---
    handlePaymentPage: () => {
        const user = AuthService.guard('trainee');
        if (user) {
            // Also need to check if redirected with ID
            const courseId = Number(Utils.getQueryParam('id'));
            const course = DataStore.getCourses().find(c => c.id === courseId);
            const backBtn = document.getElementById('backBtn');

            if (backBtn) {
                backBtn.href = `course-details.html?id=${courseId}`;
            }

            if (!course) {
                alert("Invalid checkout session.");
                window.location.href = "trainee-dashboard.html";
                return;
            }

            document.getElementById('paymentCourse').innerText = course.title;
            document.getElementById('paymentPrice').innerText = Utils.formatCurrency(course.price);

            document.getElementById('paymentForm').onsubmit = (e) => {
                e.preventDefault();

                // Simulate processing
                const btn = e.target.querySelector('button[type="submit"]');
                const originalText = btn.innerText;
                btn.disabled = true;
                btn.innerText = "Processing...";

                setTimeout(() => {
                    // Create Payment Record
                    const payment = {
                        id: Date.now(),
                        amount: course.price,
                        status: 'Paid',
                        transactionId: `TXN-${Math.floor(Math.random() * 1000000)}`,
                        provider: 'MockProvider',
                        paymentDate: new Date().toISOString(),
                        userId: user.id,
                        courseId: course.id
                    };
                    DataStore.addPayment(payment);

                    // Create Enrollment
                    DataStore.addEnrollment({
                        traineeId: user.id, // using traineeId to match C# model name but keep userId valid too
                        userId: user.id,
                        courseId: course.id,
                        studentName: user.fullName,
                        paid: true, // legacy
                        isPaid: true,
                        paymentId: payment.id,
                        enrolledAt: new Date().toISOString()
                    });

                    alert("Payment Successful! You are now enrolled.");
                    window.location.href = "trainee-dashboard.html";
                }, 1500);
            };
        }
    }
};

// Initialize App
document.addEventListener('DOMContentLoaded', App.init);

// Export logout for global scope access (HTML onclicks)
window.logout = AuthService.logout;
