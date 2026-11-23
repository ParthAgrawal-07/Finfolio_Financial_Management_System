CREATE TABLE "User" (
    User_ID VARCHAR(50) PRIMARY KEY,
    First_name VARCHAR(50) NOT NULL,
    Last_Name VARCHAR(50) NOT NULL,
    Password VARCHAR(255) NOT NULL,
    User_role VARCHAR(20) CHECK (User_role IN ('Client', 'Advisor'))
);

CREATE TABLE Company (
    Company_ID VARCHAR(50) PRIMARY KEY,
    company_name VARCHAR(100) NOT NULL,
    street VARCHAR(100),
    city VARCHAR(50),
    zip VARCHAR(20)
);

CREATE TABLE Analyst (
    Analyst_ID VARCHAR(50) PRIMARY KEY,
    analyst_name VARCHAR(100) NOT NULL,
    firm_name VARCHAR(100) NOT NULL
);

CREATE TABLE Calendar_Date (
    Date DATE PRIMARY KEY
);

CREATE TABLE User_Email (
    User_ID VARCHAR(50),
    Email VARCHAR(100),
    PRIMARY KEY (User_ID, Email),
    FOREIGN KEY (User_ID) REFERENCES "User"(User_ID) ON DELETE CASCADE
);


CREATE TABLE Security (
    Security_ID VARCHAR(50) PRIMARY KEY,
    Company_ID VARCHAR(50),
    ticker_symbol VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    security_type VARCHAR(20),
    sector VARCHAR(50),
    exchange VARCHAR(20),
    FOREIGN KEY (Company_ID) REFERENCES Company(Company_ID) ON DELETE SET NULL
);

CREATE TABLE Account (
    Account_ID VARCHAR(50) PRIMARY KEY,
    User_ID VARCHAR(50) NOT NULL,
    Account_type VARCHAR(20),
    balance DECIMAL(15, 2) DEFAULT 0.00,
    created_date DATE NOT NULL,
    FOREIGN KEY (User_ID) REFERENCES "User"(User_ID) ON DELETE CASCADE
);

CREATE TABLE Portfolio (
    Portfolio_ID VARCHAR(50) PRIMARY KEY,
    User_ID VARCHAR(50) NOT NULL,
    portfolio_name VARCHAR(100) NOT NULL,
    creation_date DATE NOT NULL,
    FOREIGN KEY (User_ID) REFERENCES "User"(User_ID) ON DELETE CASCADE
);

CREATE TABLE Transaction (
    Transaction_ID VARCHAR(50) PRIMARY KEY,
    Account_ID VARCHAR(50) NOT NULL,
    FD_ID VARCHAR(50) NOT NULL,
    txn_type VARCHAR(20) CHECK (txn_type IN ('Deposit', 'Withdrawal')),
    Amount DECIMAL(15, 2) NOT NULL,
    Timestamp TIMESTAMP NOT NULL,
    FOREIGN KEY (Account_ID) REFERENCES Account(Account_ID) ON DELETE CASCADE
    FOREIGN KEY (FD_ID) REFERENCES Fixed_Deposit(FD_ID) ON DELETE CASCADE
);

CREATE TABLE Market_Price (
    Security_ID VARCHAR(50),
    trade_date DATE,
    open_price DECIMAL(15, 2),
    high_price DECIMAL(15, 2),
    low_price DECIMAL(15, 2),
    close_price DECIMAL(15, 2),
    volume BIGINT,
    PRIMARY KEY (Security_ID, trade_date),
    FOREIGN KEY (Security_ID) REFERENCES Security(Security_ID) ON DELETE CASCADE
);

CREATE TABLE Financial_Result (
    Company_ID VARCHAR(50),
    quarter_end_date DATE,
    revenue DECIMAL(18, 2),
    net_profit DECIMAL(18, 2),
    eps DECIMAL(10, 2),
    PRIMARY KEY (Company_ID, quarter_end_date),
    FOREIGN KEY (Company_ID) REFERENCES Company(Company_ID) ON DELETE CASCADE
);

CREATE TABLE Loan (
    Loan_ID VARCHAR(50) PRIMARY KEY,
    User_ID VARCHAR(50) NOT NULL,
    Principal_amount DECIMAL(15, 2) NOT NULL,
    interest_rate DECIMAL(5, 2) NOT NULL,
    status VARCHAR(20),
    FOREIGN KEY (User_ID) REFERENCES "User"(User_ID) ON DELETE CASCADE
);

CREATE TABLE Trade_Order (
    Order_ID VARCHAR(50) PRIMARY KEY,
    Account_ID VARCHAR(50) NOT NULL,
    Security_ID VARCHAR(50) NOT NULL,
    Order_type VARCHAR(20),
    target_price DECIMAL(15, 2),
    status VARCHAR(20),
    FOREIGN KEY (Account_ID) REFERENCES Account(Account_ID) ON DELETE CASCADE,
    FOREIGN KEY (Security_ID) REFERENCES Security(Security_ID) ON DELETE CASCADE
);

CREATE TABLE Executed_Trade (
    Trade_ID VARCHAR(50) PRIMARY KEY,
    Order_ID VARCHAR(50) NOT NULL UNIQUE,
    executed_price DECIMAL(15, 2) NOT NULL,
    quantity INT NOT NULL,
    execution_timestamp TIMESTAMP NOT NULL,
    FOREIGN KEY (Order_ID) REFERENCES Trade_Order(Order_ID) ON DELETE CASCADE
);

CREATE TABLE Portfolio_Holding (
    Portfolio_ID VARCHAR(50),
    Security_ID VARCHAR(50),
    quantity_owned INT DEFAULT 0,
    average_buy_price DECIMAL(15, 2) DEFAULT 0.00,
    PRIMARY KEY (Portfolio_ID, Security_ID),
    FOREIGN KEY (Portfolio_ID) REFERENCES Portfolio(Portfolio_ID) ON DELETE CASCADE,
    FOREIGN KEY (Security_ID) REFERENCES Security(Security_ID) ON DELETE CASCADE
);

CREATE TABLE Publishes_Report (
    Analyst_ID VARCHAR(50),
    Security_ID VARCHAR(50),
    Date DATE,
    rating VARCHAR(20),
    target_price DECIMAL(15, 2),
    PRIMARY KEY (Analyst_ID, Security_ID, Date),
    FOREIGN KEY (Analyst_ID) REFERENCES Analyst(Analyst_ID) ON DELETE CASCADE,
    FOREIGN KEY (Security_ID) REFERENCES Security(Security_ID) ON DELETE CASCADE,
    FOREIGN KEY (Date) REFERENCES Calendar_Date(Date) ON DELETE CASCADE
);

CREATE TABLE Watchlist (
    User_ID VARCHAR(50),
    Security_ID VARCHAR(50),
    added_date DATE NOT NULL,
    PRIMARY KEY (User_ID, Security_ID),
    FOREIGN KEY (User_ID) REFERENCES "User"(User_ID) ON DELETE CASCADE,
    FOREIGN KEY (Security_ID) REFERENCES Security(Security_ID) ON DELETE CASCADE
);

CREATE TABLE Advises (
    assignment_ID VARCHAR(50) PRIMARY KEY,
    Advisor_ID VARCHAR(50) NOT NULL,
    Client_ID VARCHAR(50) NOT NULL,
    assignment_date DATE NOT NULL,
    FOREIGN KEY (Advisor_ID) REFERENCES "User"(User_ID) ON DELETE CASCADE,
    FOREIGN KEY (Client_ID) REFERENCES "User"(User_ID) ON DELETE CASCADE
);

CREATE TABLE Reviews (
    Review_ID VARCHAR(50) PRIMARY KEY,
    Client_ID VARCHAR(50) NOT NULL,
    Advisor_ID VARCHAR(50) NOT NULL,
    Rating INT CHECK (Rating >= 1 AND Rating <= 5),
    FOREIGN KEY (Client_ID) REFERENCES "User"(User_ID) ON DELETE CASCADE,
    FOREIGN KEY (Advisor_ID) REFERENCES "User"(User_ID) ON DELETE CASCADE
);

CREATE TABLE User_Phone (
    User_ID VARCHAR(50),
    phone_number VARCHAR(20),
    PRIMARY KEY (User_ID, phone_number),
    FOREIGN KEY (User_ID) REFERENCES "User"(User_ID) ON DELETE CASCADE
);

CREATE TABLE Company_Sector (
    Company_ID VARCHAR(50),
    sector VARCHAR(50),
    PRIMARY KEY (Company_ID, sector),
    FOREIGN KEY (Company_ID) REFERENCES Company(Company_ID) ON DELETE CASCADE
);

CREATE TABLE Fixed_Deposit (
    FD_ID VARCHAR(50) PRIMARY KEY,
    User_ID VARCHAR(50) NOT NULL,
    FD_Amount DECIMAL(15, 2) NOT NULL,
    Interest_rate DECIMAL(5, 2) NOT NULL,
    Start_date DATE NOT NULL,
    Maturity_date DATE NOT NULL,
    Status VARCHAR(20) NOT NULL,
    FOREIGN KEY (User_ID) REFERENCES "User"(User_ID) ON DELETE CASCADE
);