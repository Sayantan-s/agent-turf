"""Default sample credit_context payload for Credit Expert voice sessions."""

from copy import deepcopy
from typing import Any

SAMPLE_CREDIT_CONTEXT: dict[str, Any] = {
    "status": True,
    "data": {
        "credit_report_v3": {
            "score": "702",
            "credit_score_validity": "Valid credit score",
            "summary": {
                "securedAccounts": "1",
                "unsecuredAccounts": "9",
                "activeAccounts": "1",
                "creditCards": 0,
                "enquiries": "3",
                "ageOfAccount": {"years": "6", "months": "6"},
            },
            "tips": [
                "Pay EMIs on time",
                "Keep enquiries within 1 per month",
            ],
            "account": {
                "otherAccounts": [
                    {
                        "openDate": "17-07-2026",
                        "currentBalance": "0",
                        "sanctionedAmount": "826",
                        "accountType": "Consumer Loan",
                        "accountStatus": "Active",
                        "securityStatus": "Un-Secured",
                        "simplifiedAccountType": "Consumer Loan",
                        "accountName": "SNAPMINT FINANCIAL SERVICES PRIVATE LIMITED",
                        "installmentAmount": "",
                        "overdueAmount": "0",
                        "paymentHistory": "Aug:2026,000/XXX|Jul:2026,000/XXX|",
                        "lastPaymentDate": "28-08-2026",
                        "disputeStatus": "NO_DISPUTE",
                        "crifDisputeStatus": "NO_DISPUTE",
                        "cibilDisputeStatus": "NO_DISPUTE",
                        "experianDisputeStatus": "NO_DISPUTE",
                        "ownershipType": "Individual",
                        "dateReported": "31-08-2026",
                        "isEligibleForClosure": True,
                        "isUpcomingCloseAccount": False,
                        "disbursedDate": "17-07-2026",
                        "currentBal": "0",
                        "repaymentTenure": "0",
                        "isColending": False,
                        "account_display_name": (
                            "SNAPMINT FINANCIAL SERVICES PRIVATE LIMITED "
                            "Account with last 4 digits 2606"
                        ),
                    }
                ],
                "closedAccounts": [
                    {
                        "openDate": "09-12-2023",
                        "currentBalance": "0",
                        "sanctionedAmount": "2,800",
                        "accountType": "Personal Loan",
                        "accountStatus": "Closed",
                        "securityStatus": "Un-Secured",
                        "simplifiedAccountType": "Personal Loan",
                        "accountName": "SI CREVA CAPITAL",
                        "installmentAmount": "2,800",
                        "overdueAmount": "0",
                        "paymentHistory": (
                            "Jun:2024,000/XXX|May:2024,146/XXX|Apr:2024,115/XXX|"
                            "Mar:2024,085/XXX|Feb:2024,054/XXX|Jan:2024,025/XXX|"
                            "Dec:2023,000/XXX|"
                        ),
                        "lastPaymentDate": "01-06-2024",
                        "disputeStatus": "NO_DISPUTE",
                        "crifDisputeStatus": "NO_DISPUTE",
                        "cibilDisputeStatus": "NO_DISPUTE",
                        "experianDisputeStatus": "NO_DISPUTE",
                        "ownershipType": "Individual",
                        "dateReported": "30-06-2024",
                        "isEligibleForClosure": False,
                        "isUpcomingCloseAccount": False,
                        "fraudCTA": 0,
                        "closedDate": "16-06-2024",
                        "disbursedDate": "09-12-2023",
                        "currentBal": "0",
                        "repaymentTenure": "0",
                        "isColending": False,
                        "account_display_name": (
                            "SI CREVA CAPITAL Account with last 4 digits 6PEL"
                        ),
                    },
                    {
                        "openDate": "07-11-2021",
                        "currentBalance": "0",
                        "sanctionedAmount": "6,500",
                        "accountType": "Consumer Loan",
                        "accountStatus": "Closed",
                        "securityStatus": "Un-Secured",
                        "simplifiedAccountType": "Consumer Loan",
                        "accountName": "IDFC",
                        "installmentAmount": "",
                        "overdueAmount": "0",
                        "paymentHistory": (
                            "May:2025,000/XXX|Apr:2025,000/XXX|Mar:2025,000/XXX|"
                            "Feb:2025,000/XXX|Jan:2025,000/XXX|Dec:2024,000/XXX|"
                            "Nov:2024,000/XXX|Oct:2024,000/XXX|Sep:2024,000/XXX|"
                            "Aug:2024,000/XXX|Jul:2024,000/XXX|Jun:2024,000/XXX|"
                            "May:2024,000/XXX|Apr:2024,000/XXX|Mar:2024,000/XXX|"
                            "Feb:2024,000/XXX|Jan:2024,000/XXX|Dec:2023,000/XXX|"
                            "Nov:2023,000/XXX|Oct:2023,000/XXX|Sep:2023,000/XXX|"
                            "Aug:2023,000/XXX|Jul:2023,000/XXX|Jun:2023,000/XXX|"
                            "May:2023,000/XXX|Apr:2023,000/XXX|Mar:2023,000/XXX|"
                            "Feb:2023,000/XXX|Jan:2023,000/XXX|Dec:2022,000/XXX|"
                            "Nov:2022,000/XXX|Oct:2022,000/XXX|Sep:2022,000/XXX|"
                            "Aug:2022,000/XXX|Jul:2022,000/XXX|Jun:2022,000/XXX|"
                        ),
                        "lastPaymentDate": "26-02-2022",
                        "disputeStatus": "NO_DISPUTE",
                        "crifDisputeStatus": "NO_DISPUTE",
                        "cibilDisputeStatus": "NO_DISPUTE",
                        "experianDisputeStatus": "NO_DISPUTE",
                        "ownershipType": "Individual",
                        "dateReported": "08-05-2025",
                        "isEligibleForClosure": False,
                        "isUpcomingCloseAccount": False,
                        "fraudCTA": 0,
                        "closedDate": "08-05-2025",
                        "disbursedDate": "07-11-2021",
                        "currentBal": "0",
                        "repaymentTenure": "96",
                        "isColending": False,
                        "account_display_name": ("IDFC FIRST Bank Account with last 4 digits 3720"),
                    },
                    {
                        "openDate": "19-10-2021",
                        "currentBalance": "0",
                        "sanctionedAmount": "7,493",
                        "accountType": "Consumer Loan",
                        "accountStatus": "Closed",
                        "securityStatus": "Un-Secured",
                        "simplifiedAccountType": "Consumer Loan",
                        "accountName": "IDFC",
                        "installmentAmount": "",
                        "overdueAmount": "0",
                        "paymentHistory": (
                            "Oct:2025,000/XXX|Sep:2025,000/XXX|Aug:2025,000/XXX|"
                            "Jul:2025,000/XXX|Jun:2025,000/XXX|May:2025,000/XXX|"
                            "Apr:2025,000/XXX|Mar:2025,000/XXX|Feb:2025,000/XXX|"
                            "Jan:2025,000/XXX|Dec:2024,000/XXX|Nov:2024,000/XXX|"
                            "Oct:2024,000/XXX|Sep:2024,000/XXX|Aug:2024,000/XXX|"
                            "Jul:2024,000/XXX|Jun:2024,000/XXX|May:2024,000/XXX|"
                            "Apr:2024,000/XXX|Mar:2024,000/XXX|Feb:2024,000/XXX|"
                            "Jan:2024,000/XXX|Dec:2023,000/XXX|Nov:2023,000/XXX|"
                            "Oct:2023,726/XXX|Sep:2023,695/XXX|Aug:2023,665/XXX|"
                            "Jul:2023,634/XXX|Jun:2023,603/XXX|May:2023,573/XXX|"
                            "Apr:2023,542/XXX|Mar:2023,512/XXX|Feb:2023,481/XXX|"
                            "Jan:2023,453/XXX|Dec:2022,422/XXX|Nov:2022,391/XXX|"
                        ),
                        "lastPaymentDate": "05-09-2025",
                        "disputeStatus": "NO_DISPUTE",
                        "crifDisputeStatus": "NO_DISPUTE",
                        "cibilDisputeStatus": "NO_DISPUTE",
                        "experianDisputeStatus": "NO_DISPUTE",
                        "ownershipType": "Individual",
                        "dateReported": "31-10-2025",
                        "isEligibleForClosure": False,
                        "isUpcomingCloseAccount": False,
                        "fraudCTA": 0,
                        "closedDate": "13-10-2025",
                        "disbursedDate": "19-10-2021",
                        "currentBal": "0",
                        "repaymentTenure": "72",
                        "isColending": False,
                        "account_display_name": ("IDFC FIRST Bank Account with last 4 digits 3651"),
                    },
                    {
                        "openDate": "04-09-2018",
                        "currentBalance": "0",
                        "sanctionedAmount": "64,000",
                        "accountType": "Two-Wheeler Loan",
                        "accountStatus": "Closed",
                        "securityStatus": "Secured",
                        "simplifiedAccountType": "Two-Wheeler Loan",
                        "accountName": "TVS CREDIT SERVICES LIMITED",
                        "installmentAmount": "3,253/Monthly",
                        "overdueAmount": "0",
                        "paymentHistory": (
                            "Feb:2020,000/XXX|Jan:2020,085/XXX|Dec:2019,085/XXX|"
                            "Nov:2019,084/XXX|Oct:2019,085/XXX|Sep:2019,115/XXX|"
                            "Aug:2019,085/XXX|Jul:2019,085/XXX|Jun:2019,084/XXX|"
                            "May:2019,085/XXX|Apr:2019,082/XXX|Mar:2019,083/XXX|"
                            "Feb:2019,XXX/XXX|Jan:2019,085/XXX|Dec:2018,054/XXX|"
                            "Nov:2018,023/XXX|Oct:2018,000/XXX|Sep:2018,000/XXX|"
                        ),
                        "lastPaymentDate": "29-02-2020",
                        "disputeStatus": "NO_DISPUTE",
                        "crifDisputeStatus": "NO_DISPUTE",
                        "cibilDisputeStatus": "NO_DISPUTE",
                        "experianDisputeStatus": "NO_DISPUTE",
                        "ownershipType": "Individual",
                        "dateReported": "30-04-2020",
                        "isEligibleForClosure": False,
                        "isUpcomingCloseAccount": False,
                        "fraudCTA": 0,
                        "closedDate": "29-02-2020",
                        "disbursedDate": "04-09-2018",
                        "currentBal": "0",
                        "repaymentTenure": "24",
                        "isColending": False,
                        "account_display_name": (
                            "TVS CREDIT SERVICES LIMITED Account with last 4 digits 9889"
                        ),
                    },
                    {
                        "openDate": "26-07-2022",
                        "currentBalance": "0",
                        "sanctionedAmount": "2,800",
                        "accountType": "Personal Loan",
                        "accountStatus": "Closed",
                        "securityStatus": "Un-Secured",
                        "simplifiedAccountType": "Personal Loan",
                        "accountName": "SI CREVA CAPITAL",
                        "installmentAmount": "1,000/Monthly",
                        "overdueAmount": "0",
                        "paymentHistory": (
                            "Apr:2023,000/XXX|Mar:2023,XXX/XXX|Feb:2023,000/XXX|"
                            "Jan:2023,000/XXX|Dec:2022,000/XXX|Nov:2022,000/XXX|"
                            "Oct:2022,XXX/XXX|Sep:2022,016/XXX|Aug:2022,000/XXX|"
                            "Jul:2022,000/XXX|"
                        ),
                        "lastPaymentDate": "23-11-2022",
                        "disputeStatus": "NO_DISPUTE",
                        "crifDisputeStatus": "NO_DISPUTE",
                        "cibilDisputeStatus": "NO_DISPUTE",
                        "experianDisputeStatus": "NO_DISPUTE",
                        "ownershipType": "Individual",
                        "dateReported": "30-04-2023",
                        "isEligibleForClosure": False,
                        "isUpcomingCloseAccount": False,
                        "fraudCTA": 0,
                        "closedDate": "03-04-2023",
                        "disbursedDate": "26-07-2022",
                        "currentBal": "0",
                        "repaymentTenure": "1",
                        "isColending": False,
                        "account_display_name": (
                            "SI CREVA CAPITAL Account with last 4 digits EZ6V"
                        ),
                    },
                    {
                        "openDate": "18-11-2023",
                        "currentBalance": "0",
                        "sanctionedAmount": "11,896",
                        "accountType": "Consumer Loan",
                        "accountStatus": "Closed",
                        "securityStatus": "Un-Secured",
                        "simplifiedAccountType": "Consumer Loan",
                        "accountName": "DMI FINANCE PRIVATE LIMITED",
                        "installmentAmount": "",
                        "overdueAmount": "0",
                        "paymentHistory": (
                            "Nov:2024,000/XXX|Oct:2024,000/XXX|Sep:2024,000/XXX|"
                            "Aug:2024,000/XXX|Jul:2024,000/XXX|Jun:2024,000/XXX|"
                            "May:2024,000/XXX|Apr:2024,000/XXX|Mar:2024,000/XXX|"
                            "Feb:2024,000/XXX|Jan:2024,000/XXX|Dec:2023,000/XXX|"
                            "Nov:2023,000/XXX|"
                        ),
                        "lastPaymentDate": "",
                        "disputeStatus": "NO_DISPUTE",
                        "crifDisputeStatus": "NO_DISPUTE",
                        "cibilDisputeStatus": "NO_DISPUTE",
                        "experianDisputeStatus": "NO_DISPUTE",
                        "ownershipType": "Individual",
                        "dateReported": "30-11-2024",
                        "isEligibleForClosure": False,
                        "isUpcomingCloseAccount": False,
                        "fraudCTA": 0,
                        "closedDate": "30-11-2024",
                        "disbursedDate": "18-11-2023",
                        "currentBal": "0",
                        "repaymentTenure": "0",
                        "isColending": False,
                        "account_display_name": (
                            "DMI FINANCE PRIVATE LIMITED Account with last 4 digits 9652"
                        ),
                    },
                    {
                        "openDate": "15-03-2024",
                        "currentBalance": "0",
                        "sanctionedAmount": "42,000",
                        "accountType": "Consumer Loan",
                        "accountStatus": "Closed",
                        "securityStatus": "Un-Secured",
                        "simplifiedAccountType": "Consumer Loan",
                        "accountName": "BAJAJ FINANCE LIMITED",
                        "installmentAmount": "3,500/Monthly",
                        "overdueAmount": "0",
                        "paymentHistory": (
                            "Nov:2024,000/XXX|Oct:2024,000/XXX|Sep:2024,000/XXX|"
                            "Aug:2024,000/XXX|Jul:2024,000/XXX|Jun:2024,000/XXX|"
                            "May:2024,000/XXX|Apr:2024,000/XXX|Mar:2024,000/XXX|"
                        ),
                        "lastPaymentDate": "02-11-2024",
                        "disputeStatus": "NO_DISPUTE",
                        "crifDisputeStatus": "NO_DISPUTE",
                        "cibilDisputeStatus": "NO_DISPUTE",
                        "experianDisputeStatus": "NO_DISPUTE",
                        "ownershipType": "Individual",
                        "dateReported": "15-01-2025",
                        "isEligibleForClosure": False,
                        "isUpcomingCloseAccount": False,
                        "fraudCTA": 0,
                        "closedDate": "04-11-2024",
                        "disbursedDate": "15-03-2024",
                        "currentBal": "0",
                        "repaymentTenure": "12",
                        "isColending": False,
                        "account_display_name": (
                            "BAJAJ FINANCE LIMITED Account with last 4 digits 1700"
                        ),
                    },
                    {
                        "openDate": "29-12-2018",
                        "currentBalance": "0",
                        "sanctionedAmount": "1,200",
                        "accountType": "Personal Loan",
                        "accountStatus": "Closed",
                        "securityStatus": "Un-Secured",
                        "simplifiedAccountType": "Personal Loan",
                        "accountName": "AKARA CAPITAL ADVISORS PRIVATE LIMITED",
                        "installmentAmount": "",
                        "overdueAmount": "0",
                        "paymentHistory": (
                            "Jun:2025,000/XXX|May:2025,900/XXX|Apr:2025,900/XXX|"
                            "Mar:2025,900/XXX|Feb:2025,900/XXX|Jan:2025,900/XXX|"
                            "Dec:2024,900/XXX|Nov:2024,900/XXX|Oct:2024,XXX/XXX|"
                            "Sep:2024,900/XXX|Aug:2024,900/XXX|Jul:2024,900/XXX|"
                            "Jun:2024,900/XXX|May:2024,900/XXX|Apr:2024,900/XXX|"
                            "Mar:2024,900/XXX|Feb:2024,900/XXX|Jan:2024,900/XXX|"
                            "Dec:2023,900/XXX|Nov:2023,XXX/XXX|Oct:2023,900/XXX|"
                            "Sep:2023,900/XXX|Aug:2023,900/XXX|Jul:2023,900/XXX|"
                            "Jun:2023,900/XXX|May:2023,900/XXX|Apr:2023,900/XXX|"
                            "Mar:2023,900/STD|Feb:2023,900/STD|Jan:2023,900/STD|"
                            "Dec:2022,900/STD|Nov:2022,900/STD|Oct:2022,900/STD|"
                            "Sep:2022,900/STD|Aug:2022,900/STD|Jul:2022,900/STD|"
                        ),
                        "lastPaymentDate": "18-06-2025",
                        "disputeStatus": "NO_DISPUTE",
                        "crifDisputeStatus": "NO_DISPUTE",
                        "cibilDisputeStatus": "NO_DISPUTE",
                        "experianDisputeStatus": "NO_DISPUTE",
                        "ownershipType": "Individual",
                        "dateReported": "30-06-2025",
                        "isEligibleForClosure": False,
                        "isUpcomingCloseAccount": False,
                        "fraudCTA": 0,
                        "closedDate": "18-06-2025",
                        "disbursedDate": "29-12-2018",
                        "currentBal": "0",
                        "repaymentTenure": "0",
                        "isColending": False,
                        "account_display_name": (
                            "Akara Capital Advisors Private Limited Account with last 4 digits 4369"
                        ),
                    },
                    {
                        "openDate": "25-04-2022",
                        "currentBalance": "0",
                        "sanctionedAmount": "0",
                        "accountType": "Credit Card",
                        "accountStatus": "Closed",
                        "securityStatus": "Un-Secured",
                        "simplifiedAccountType": "Credit Card",
                        "accountName": "SBM BANK (INDIA) LIMITED",
                        "installmentAmount": "",
                        "overdueAmount": "0",
                        "paymentHistory": (
                            "Dec:2022,000/STD|Nov:2022,XXX/XXX|Oct:2022,000/STD|"
                            "Sep:2022,XXX/XXX|Aug:2022,000/STD|Jul:2022,XXX/XXX|"
                            "Jun:2022,XXX/XXX|May:2022,XXX/XXX|"
                        ),
                        "lastPaymentDate": "",
                        "disputeStatus": "NO_DISPUTE",
                        "crifDisputeStatus": "NO_DISPUTE",
                        "cibilDisputeStatus": "NO_DISPUTE",
                        "experianDisputeStatus": "NO_DISPUTE",
                        "ownershipType": "Individual",
                        "dateReported": "31-12-2022",
                        "isEligibleForClosure": False,
                        "isUpcomingCloseAccount": False,
                        "fraudCTA": 0,
                        "closedDate": "09-12-2022",
                        "disbursedDate": "25-04-2022",
                        "currentBal": "0",
                        "repaymentTenure": "0",
                        "visibleName": "SBM Bank",
                        "isColending": False,
                        "account_display_name": ("SBM Bank Account with last 4 digits 8089"),
                    },
                ],
                "disputeAttemptedAccounts": [],
                "highUtilisationAccounts": [],
                "latePaymentAccounts": [],
                "newlyOpenedAccounts": [],
                "writtenOffAccounts": [],
                "overdueAccounts": [],
            },
            "status": "success",
            "detailedScoreText": "",
            "creditBureau": "Crif",
            "enquiryAccounts": [
                {
                    "enquiryDate": "07-09-2026",
                    "accountName": "HDFC BANK LTD",
                    "enquiryPurpose": "Credit Card",
                    "amount": "10,000",
                },
                {
                    "enquiryDate": "14-07-2026",
                    "accountName": "INNOFIN SOLUTIONS PRIVATE LIMITED",
                    "enquiryPurpose": "OTHER",
                    "amount": "10,000",
                },
                {
                    "enquiryDate": "06-03-2026",
                    "accountName": "UTKARSH SMALL FINANCE BANK LIMITED",
                    "enquiryPurpose": "Credit Card",
                    "amount": "0",
                },
                {
                    "enquiryDate": "13-08-2025",
                    "accountName": "HDFC BANK LTD",
                    "enquiryPurpose": "Credit Card",
                    "amount": "1,000",
                },
                {
                    "enquiryDate": "23-05-2025",
                    "accountName": "CHOLAMANDALAM INVESTMENT AND FIN COMPANY LTD",
                    "enquiryPurpose": "Consumer Loan",
                    "amount": "10,000",
                },
                {
                    "enquiryDate": "21-03-2025",
                    "accountName": "HDFC BANK",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "18-04-2025",
                    "accountName": "BAJAJ FIN LTD",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "18-04-2025",
                    "accountName": "HLF",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "25-04-2025",
                    "accountName": "ICICI BANK",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "23-05-2025",
                    "accountName": "DMIFINANCE",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "02-07-2025",
                    "accountName": "ICICI BANK",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "04-10-2025",
                    "accountName": "ICICI BANK",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "25-10-2025",
                    "accountName": "PIRAMALFIN",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "24-11-2025",
                    "accountName": "ICICI BANK",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "28-11-2025",
                    "accountName": "BAJAJ FIN LTD",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "09-12-2025",
                    "accountName": "SBI",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Crif",
                },
                {
                    "enquiryDate": "10-12-2025",
                    "accountName": "SBI",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Crif",
                },
                {
                    "enquiryDate": "19-12-2025",
                    "accountName": "SBI",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Crif",
                },
                {
                    "enquiryDate": "22-12-2025",
                    "accountName": "SBI",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Crif",
                },
                {
                    "enquiryDate": "23-02-2026",
                    "accountName": "ICICI BANK",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "13-04-2026",
                    "accountName": "ICICI BANK",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "18-08-2026",
                    "accountName": "RINGKISSHTSICREV",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "01-09-2026",
                    "accountName": "BAJAJ FIN LTD",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "19-09-2026",
                    "accountName": "RINGKISSHTSICREV",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "07-10-2026",
                    "accountName": "TRUE CREDITS",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "30-10-2026",
                    "accountName": "RINGKISSHTSICREV",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
                {
                    "enquiryDate": "03-11-2026",
                    "accountName": "TRUE CREDITS",
                    "enquiryPurpose": None,
                    "amount": None,
                    "bureauName": "Cibil",
                },
            ],
            "lastUpdatedAt": "2026-09-11T14:53:09.000Z",
            "creditActiveSince": "04-09-2018",
            "days_since_report_refresh": 98,
        },
        "Changes_in_last_60days": {
            "window_days": 60,
            "recently_opened_accounts": [],
            "recently_closed_accounts": [],
            "credit_mix_changes": {
                "new_secured_accounts": [],
                "closed_secured_accounts": [],
            },
            "enquiry_changes": {
                "recent_enquiries": [
                    {
                        "enquiryDate": "30-10-2026",
                        "accountName": "RINGKISSHTSICREV",
                        "enquiryPurpose": None,
                        "amount": None,
                        "bureauName": "Cibil",
                    },
                    {
                        "enquiryDate": "03-11-2026",
                        "accountName": "TRUE CREDITS",
                        "enquiryPurpose": None,
                        "amount": None,
                        "bureauName": "Cibil",
                    },
                ]
            },
            "payment_changes": [],
            "new_overdues": [],
            "new_written_off": [],
            "high_utilisation_accounts": [],
        },
        "score_trend": {
            "credit_bureau": "Experian",
            "current_score": 527,
            "highest_score_ever": {"date": "24-12-2023", "score": 527},
            "last_refreshed": "2023-12-24T16:05:43.162Z",
            "history": [
                {"24-12-2023": 527},
                {"24-12-2023": 527},
            ],
        },
        "priority_issues_and_resolution_current_report": {
            "issues_found_count": 2,
            "top_issues": [
                {
                    "priority": 5,
                    "category": "too_many_enquiries",
                    "criticality": "Medium",
                    "lender": None,
                    "issue": "4 credit enquiries in the last 90 days",
                    "recommendation": (
                        "Avoid applying for additional credit products for the next few months."
                    ),
                },
                {
                    "priority": 6,
                    "category": "poor_credit_mix",
                    "criticality": "Low",
                    "lender": None,
                    "issue": "No secured credit products in the mix",
                    "recommendation": (
                        "Consider adding a secured credit product (gold loan, FD-backed card) "
                        "to diversify credit mix."
                    ),
                },
            ],
            "note": "Only 2 genuine issue(s) found - returning 2 rather than padding to 4.",
        },
        "score_change_factors": {
            "old_score_report_date": "24-12-2023",
            "new_score_report_date": "2023-12-24",
            "time_gap_between_today_and_new_score_report_date": 1090,
            "time_gap_between_old_and_new_score_report_date": 0,
            "old_score": 527,
            "new_score": 702,
            "points_change": 175,
            "direction": "increase",
            "old_score_validity": "Valid credit score",
            "new_score_validity": "Valid credit score",
            "net_activity_note": None,
            "top_negative_factors": [],
            "top_positive_factors": [],
            "negative_factor_count": 0,
            "positive_factor_count": 0,
        },
        "_meta": {
            "assembled_at": "2026-12-18T14:02:19.016Z",
            "user_id": "OATlg4Srx4fQehHNnAbgxyG6bWa2",
            "window_days": 60,
            "part_timestamps": {
                "credit_report_v3": "2026-09-11",
                "score_changes_summary": "2026-12-18",
                "score_trend": "2023-12-24T16:05:43.162Z",
            },
            "source_availability": {
                "credit_report_v3": True,
                "score_trend": True,
            },
        },
    },
}


def get_sample_credit_context() -> dict[str, Any]:
    """Return a deep copy of the default sample credit context."""
    return deepcopy(SAMPLE_CREDIT_CONTEXT)
