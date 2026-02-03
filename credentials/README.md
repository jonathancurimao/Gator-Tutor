# Credentials Folder

## The purpose of this folder is to store all credentials needed to log into your server and databases. This is important for many reasons. But the two most important reasons is
    1. Grading , servers and databases will be logged into to check code and functionality of application. Not changes will be unless directed and coordinated with the team.
    2. Help. If a class TA or class CTO needs to help a team with an issue, this folder will help facilitate this giving the TA or CTO all needed info AND instructions for logging into your team's server. 


# Below is a list of items required. Missing items will causes points to be deducted from multiple milestone submissions.

1. Server URL or IP:    18.219.104.210
2. SSH username:        ubuntu
3. SSH password or key: KEY UPLOADED (please use the Team07Key.pem file as your key)
4. URL:                 http://18.219.104.210:3000/
   PORT:                3000
5. Database username:   t7backend
6. Database password:   t7backend
7. Database name:       appDB

To start up the server in the terminal: 
- cd to `csc648-fa25-145-team07/credentials`
- Before running the ssh command, run `chmod 400 "Team07Key.pem"`
- Next, run `ssh -i "Team07Key.pem" ubuntu@ec2-18-219-104-210.us-east-2.compute.amazonaws.com`
- After tunneling into the server, cd to `appDB/`
- Run `npm start`

# Most important things to Remember
## These values need to kept update to date throughout the semester. <br>
## <strong>Failure to do so will result it points be deducted from milestone submissions.</strong><br>
## You may store the most of the above in this README.md file. DO NOT Store the SSH key or any keys in this README.md file.
