import type { SyllabusModule } from "@/lib/syllabusData";

export function getModulesForSubject(name: string): SyllabusModule[] {
  const upper = name.toUpperCase();
  if (upper.includes("DATA STRUCTURE") || upper.includes("DSA")) {
    return [
      { title: "Arrays, Strings & Linked Lists", desc: "Memory allocation, pointer manipulation, singly and doubly linked lists, and basic operations." },
      { title: "Stacks & Queues", desc: "LIFO and FIFO principles, circular queues, priority queues, and application in parsing." },
      { title: "Trees & Graphs", desc: "Binary search trees, AVL trees, graph representations, BFS, DFS, and spanning trees." },
      { title: "Sorting & Searching", desc: "Comparison-based sorting (Quick, Merge, Heap), linear/binary search, and hashing." },
      { title: "Advanced Data Structures", desc: "Tries, B-Trees, Fibonacci heaps, and disjoint set data structures." },
    ];
  }
  if (upper.includes("DIGITAL ELECTRONICS") || upper === "DE") {
    return [
      { title: "Unit I: Number Systems & Boolean Algebra", desc: "Binary codes, Boolean minimization using K-maps and Quine-McCluskey method, and logic gate implementation." },
      { title: "Unit II: Combinational Logic Design", desc: "Design of adders, subtractors, code converters, decoders, encoders, multiplexers, and demultiplexers." },
      { title: "Unit III: Sequential Logic Design", desc: "Latches, flip-flops (SR, JK, D, T), excitation tables, shift registers, and design of synchronous/asynchronous counters." },
      { title: "Unit IV: Finite State Machines & Logic Families", desc: "State diagrams, state reduction, Mealy and Moore models, and TTL/CMOS logic families." },
    ];
  }
  if (upper.includes("SIGNALS") || upper === "SS") {
    return [
      { title: "Unit I: Classification of Signals & Systems", desc: "Continuous-time and discrete-time signals, operations on signals, and system properties (causality, linearity, time-invariance)." },
      { title: "Unit II: Linear Time-Invariant Systems & Convolution", desc: "Impulse response, convolution integral and sum, and LTI system properties in time domain." },
      { title: "Unit III: Fourier Analysis", desc: "Continuous-Time Fourier Transform (CTFT), Discrete-Time Fourier Transform (DTFT), properties, and frequency response." },
      { title: "Unit IV: Laplace & Z-Transforms", desc: "Laplace transform, Z-transform, Region of Convergence (ROC), properties, inverse transforms, and LTI system analysis." },
    ];
  }
  if (upper.includes("ELECTRONIC DEVICES") || upper === "EDC") {
    return [
      { title: "Unit I: Semiconductor Diodes & Special Devices", desc: "PN junction diode, Zener diode, Varactor diode, BJT structure/characteristics, and MOSFET structure/characteristics." },
      { title: "Unit II: MOSFET DC Analysis & Biasing", desc: "MOSFET DC biasing configurations, load lines, and bias stability analysis." },
      { title: "Unit III: MOSFET AC Analysis & Amplifiers", desc: "MOSFET small-signal model, Common Source, Common Gate, and Common Drain amplifier configurations." },
      { title: "Unit IV: Feedback Amplifiers & Oscillators", desc: "Feedback concepts, feedback topologies (voltage/current, series/shunt), and Barkhausen criterion for oscillators." },
    ];
  }
  if (upper.includes("CALCULUS") || upper === "CSM") {
    return [
      { title: "Unit I: Vector Calculus", desc: "Gradient, divergence, curl, line integrals, surface integrals, volume integrals, and Green’s, Stokes’, and Divergence theorems." },
      { title: "Unit II: Multiple Integrals & Applications", desc: "Double and triple integrals, change of variables, jacobians, area, and volume calculation." },
      { title: "Unit III: Probability Distributions", desc: "Random variables, probability mass/density functions, mathematical expectation, Binomial, Poisson, and Normal distributions." },
      { title: "Unit IV: Statistical Inference & Hypothesis Testing", desc: "Sampling distributions, central limit theorem, testing of hypothesis (Z-test, t-test, Chi-square test), and confidence intervals." },
    ];
  }
  if (upper.includes("PEACE") || upper.includes("SCIENCE, RELIGION") || upper === "SRS") {
    return [
      { title: "Unit I: Science and Spirituality Integration", desc: "Methods of science vs methods of religion, philosophy of science, and synthesis of science and spirituality." },
      { title: "Unit II: Human Values & Ethics", desc: "Truth, right conduct, peace, love, non-violence, professional ethics, and moral development models." },
      { title: "Unit III: World Religions & Spiritual Philosophies", desc: "Core teachings of major world religions, common values, and inter-religious dialogue for peace." },
      { title: "Unit IV: Mind, Consciousness & Well-being", desc: "Stress management, mindfulness, meditation, spiritual practices, and holistic health and wellness." },
    ];
  }
  if (upper.includes("DATABASE") || upper.includes("DBMS")) {
    return [
      { title: "Introduction & ER Modeling", desc: "Database architecture, entity-relationship diagrams, relational models, and schema design." },
      { title: "Relational Algebra & SQL", desc: "Selection, projection, joins, complex SQL queries, views, and triggers." },
      { title: "Normalization & Schema Refinement", desc: "Functional dependencies, 1NF, 2NF, 3NF, BCNF, and lossless decomposition." },
      { title: "Transaction Management & Concurrency", desc: "ACID properties, serializability, two-phase locking, and deadlock handling." },
      { title: "Indexing & Storage", desc: "B+ trees, hash indexing, query processing, and query optimization techniques." },
    ];
  }
  if (upper.includes("MACHINE LEARNING") || upper === "ML") {
    return [
      { title: "Unit I: Introduction to ML & Data Preparation", desc: "Supervised/unsupervised/reinforcement learning, encoding, preprocessing, EDA, cross-validation, and PCA." },
      { title: "Unit II: Supervised Learning Techniques", desc: "Decision trees, SVM, nearest neighbour, evaluation metrics, ensemble methods, and class imbalance handling." },
      { title: "Unit III: Unsupervised Learning", desc: "Hierarchical clustering, K-Medoids, DBSCAN, BIRCH, CURE, quality metrics, and EM algorithm." },
      { title: "Unit IV: Advanced ML Models", desc: "Regression, regularization, LASSO, HMM, and anomaly/outlier detection." },
      { title: "Unit V: Trends in Machine Learning", desc: "Bayesian networks, genetic algorithms, reinforcement, active, and transfer learning applications." },
    ];
  }
  if (upper.includes("SOFTWARE ENGINEERING") || upper === "SEM") {
    return [
      { title: "Unit I: Software Engineering & Requirements", desc: "Process models (waterfall, spiral, agile), SRS, and functional/non-functional requirements." },
      { title: "Unit II: Software Design", desc: "Cohesion/coupling, ER/DFD, UML static and dynamic modelling." },
      { title: "Unit III: Software Project Management", desc: "Metrics, function points, COCOMO II, PERT/CPM, and risk management." },
      { title: "Unit IV: Testing", desc: "V-model, white/black box testing, unit/integration/system testing, and test plans." },
      { title: "Unit V: Trends in Software Engineering", desc: "Agile/XP practices, DevOps toolchain, and SE in IoT, data science, cloud, and security." },
    ];
  }
  if (upper.includes("DATA VISUALIZATION")) {
    return [
      { title: "Python Programming Basics", desc: "Variables, collections, conditionals, functions, and file handling for visualization workflows." },
      { title: "Visualization Libraries", desc: "Effective visualization principles with Excel, Matplotlib, and Seaborn case studies." },
      { title: "Tableau Dashboards", desc: "Connectivity, charts, advanced reports, dashboards, calculations, and filters." },
      { title: "Power BI Analytics", desc: "Connections, data modelling, dashboards, reports, and charts." },
    ];
  }
  if (upper.includes("OPERATING SYSTEM") || upper.includes("OS")) {
    return [
      { title: "Unit I: Introduction to Operating Systems", desc: "OS types and services, Linux commands, and shell programming." },
      { title: "Unit II: Process Management", desc: "Process states, PCB, threads, and FCFS/SJF/RR scheduling." },
      { title: "Unit III: Concurrency Control", desc: "Critical section, semaphores, classical IPC problems, and deadlock handling." },
      { title: "Unit IV: Memory Management", desc: "Partitioning, virtual memory, paging/segmentation, and page replacement algorithms." },
      { title: "Unit V: I/O and File Management", desc: "I/O hardware, file systems, allocation methods, and disk scheduling." },
    ];
  }
  if (upper.includes("NETWORK") || upper.includes("CN")) {
    return [
      { title: "Network Models & Physical Layer", desc: "OSI and TCP/IP reference models, transmission media, switching, and multiplexing techniques." },
      { title: "Data Link Layer & LANs", desc: "Framing, error detection/correction (CRC), MAC protocols (CSMA/CD, CSMA/CA), and Ethernet." },
      { title: "Network Layer & Routing", desc: "IPv4/IPv6 addressing, subnetting, routing algorithms (Distance Vector, Link State), and ICMP/ARP." },
      { title: "Transport Layer Protocols", desc: "UDP, TCP connection management, flow control, congestion control, and socket programming." },
      { title: "Application Layer & Security", desc: "DNS, HTTP, FTP, SMTP, cryptography basics, SSL/TLS, and network security protocols." },
    ];
  }
  if (upper.includes("ANALOG CIRCUITS") || upper === "ACA") {
    return [
      { title: "Unit I: MOSFET Characteristics & DC Analysis", desc: "MOSFET DC analysis, biasing circuits, and load line configuration." },
      { title: "Unit II: Amplifiers & Feedback Systems", desc: "MOSFET AC analysis, differential amplifiers, and feedback topologies." },
      { title: "Unit III: Operational Amplifiers (Op-Amps)", desc: "Linear and non-linear Op-Amp applications, summing amplifiers, and frequency response." },
      { title: "Unit IV: Data Converters (DAC & ADC)", desc: "Weighted binary DAC, R-2R ladder, Flash ADC, and Successive Approximation Register (SAR) ADC." },
    ];
  }
  if (upper.includes("COMMUNICATION SYSTEMS") || upper === "COS") {
    return [
      { title: "Unit I: Amplitude Modulation (AM)", desc: "Double sideband, single sideband, vestigial sideband transmission, and AM demodulators." },
      { title: "Unit II: Angle Modulation (FM & PM)", desc: "Frequency modulation, phase modulation, narrow-band FM, wide-band FM, and demodulation techniques." },
      { title: "Unit III: Random Processes & Noise", desc: "Probability theory, random variables, stationary processes, power spectral density, and noise in modulation." },
      { title: "Unit IV: Pulse & Digital Modulation", desc: "Sampling theorem, PAM, PWM, PPM, and introduction to digital encoding schemes." },
    ];
  }
  if (upper.includes("CONTROL SYSTEMS") || upper === "CSFL") {
    return [
      { title: "Unit I: Control Systems & Modeling", desc: "Mathematical modeling of physical systems, transfer functions, and block diagram reduction." },
      { title: "Unit II: Time Domain Analysis & Stability", desc: "Transient and steady-state response, Routh-Hurwitz stability criterion, and Root Locus techniques." },
      { title: "Unit III: Frequency Domain Analysis", desc: "Bode plots, Nyquist stability criterion, polar plots, and design of compensators." },
      { title: "Unit IV: Fuzzy Logic Controllers", desc: "Fuzzy sets, membership functions, fuzzification, fuzzy rules, defuzzification, and controller applications." },
    ];
  }
  if (upper.includes("MICROCONTROLLER") || upper === "MA") {
    return [
      { title: "Unit I: 8051 Microcontroller Architecture", desc: "Pin diagram, internal memory organization, register banks, SFRs, and addressing modes." },
      { title: "Unit II: Programming & Instruction Set", desc: "Assembly language programming, data transfer, arithmetic and logical instructions, and I/O programming." },
      { title: "Unit III: Hardware & Peripheral Interfacing", desc: "Interfacing displays (LCD, 7-Segment), keyboards, ADCs/DACs, and DC/Stepper motors." },
      { title: "Unit IV: Timers, Interrupts & Serial Communication", desc: "Timer/Counter programming, external interrupts, serial port programming, and RS-232 standards." },
    ];
  }
  return [
    { title: "Unit I: Core Principles & Theoretical Foundations", desc: "Fundamental definitions, historical context, underlying mathematical models, and primary architectural concepts." },
    { title: "Unit II: Operational Workflows & System Mechanisms", desc: "Detailed structural breakdown, core operational workflows, intermediate theorems, and standard analytical methodologies." },
    { title: "Unit III: Advanced Methodologies & Subsystem Design", desc: "In-depth exploration of complex subsystems, advanced algorithmic approaches, and structural optimization techniques." },
    { title: "Unit IV: Industry Implementation & Practical Applications", desc: "Real-world case studies, contemporary industry tooling, practical project synthesis, and comprehensive performance evaluation." },
  ];
}
